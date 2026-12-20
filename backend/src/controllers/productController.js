import db from '../config/database.js';
import { ProductModel } from '../models/Product.js';
import { CategoryModel } from '../models/Category.js';

export const productController = {
  getProducts(req, res) {
    const { category, brand, search } = req.query;
    const products = ProductModel.findAll({ category, brand, search });
    return res.json(products);
  },

  getProductById(req, res) {
    const product = ProductModel.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    return res.json(product);
  },

  validateCart(req, res) {
    const { items = [] } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ valid: false, error: 'Your cart is empty', items: [] });
    }

    const validatedItems = [];
    const issues = [];
    const skuAllocated = new Map();
    let priceChanged = false;

    for (const item of items) {
      const requestedQty = Math.floor(Number(item.quantity) || 0);
      if (requestedQty < 1) {
        issues.push(`Invalid quantity for "${item.name || 'item'}"`);
        continue;
      }

      const dbProd = item.id ? ProductModel.findById(item.id) : null;
      if (!dbProd) {
        issues.push(`"${item.name || 'Product'}" is no longer available`);
        continue;
      }

      if (
        item.price !== undefined &&
        Number.isFinite(Number(item.price)) &&
        Math.abs(Number(item.price) - Number(dbProd.price)) >= 0.01
      ) {
        priceChanged = true;
        issues.push(
          `Price for "${dbProd.name}" updated from $${Number(item.price).toFixed(2)} to $${Number(dbProd.price).toFixed(2)} — please review your updated order total.`
        );
      }

      if (!dbProd.inStock || dbProd.stock <= 0) {
        issues.push(`"${dbProd.name}" is currently out of stock`);
        validatedItems.push({
          ...item,
          price: dbProd.price,
          originalPrice: dbProd.originalPrice,
          stock: 0,
          inStock: false,
          quantity: requestedQty,
        });
        continue;
      }

      const alreadyAllocated = skuAllocated.get(dbProd.id) || 0;
      const remainingForSku = Math.max(0, Number(dbProd.stock) - alreadyAllocated);

      if (remainingForSku <= 0) {
        issues.push(
          `Total quantity across variations of "${dbProd.name}" exceeds available stock (${dbProd.stock})`
        );
        continue;
      }

      const clampedQty = Math.min(remainingForSku, requestedQty);
      skuAllocated.set(dbProd.id, alreadyAllocated + clampedQty);

      if (clampedQty < requestedQty) {
        issues.push(
          `Only ${dbProd.stock} total unit(s) of "${dbProd.name}" available — quantity adjusted`
        );
      }

      validatedItems.push({
        ...item,
        name: dbProd.name,
        brand: dbProd.brand,
        category: dbProd.category,
        price: dbProd.price,
        originalPrice: dbProd.originalPrice,
        stock: dbProd.stock,
        inStock: dbProd.inStock,
        image: item.image || dbProd.image,
        quantity: clampedQty,
      });
    }

    return res.json({
      valid: issues.length === 0 && validatedItems.length > 0,
      priceChanged,
      issues,
      items: validatedItems,
    });
  },

  getAdminProducts(req, res) {
    const { category, brand, search, status = 'all' } = req.query || {};
    let list = ProductModel.findAll({
      category,
      brand,
      search,
      includeArchived: true,
    });
    if (status === 'active') {
      list = list.filter((p) => !p.archived);
    } else if (status === 'archived') {
      list = list.filter((p) => p.archived);
    } else if (status === 'out_of_stock') {
      list = list.filter((p) => !p.archived && p.stock <= 0);
    } else if (status === 'low_stock') {
      list = list.filter((p) => !p.archived && p.stock > 0 && p.stock <= 10);
    }
    return res.json(list);
  },

  createProduct(req, res) {
    const { name, price } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }
    if (price === undefined || price === null || Number.isNaN(Number(price)) || Number(price) <= 0) {
      return res.status(400).json({ error: 'A valid product price greater than 0 is required' });
    }
    try {
      const created = ProductModel.create(req.body, req.user);
      return res.status(201).json(created);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed: products.sku')) {
        return res.status(409).json({ error: 'A product with this SKU already exists' });
      }
      return res.status(err.status || 400).json({ error: err.message || 'Failed to create product' });
    }
  },

  updateProduct(req, res) {
    try {
      const updated = ProductModel.update(req.params.id, req.body || {}, req.user);
      if (!updated) return res.status(404).json({ error: 'Product not found' });
      return res.json(updated);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed: products.sku')) {
        return res.status(409).json({ error: 'A product with this SKU already exists' });
      }
      return res.status(err.status || 400).json({ error: err.message || 'Failed to update product' });
    }
  },

  deleteProduct(req, res) {
    try {
      const removed = ProductModel.delete(req.params.id, {
        forceHardDelete: req.query?.force === '1',
      });
      if (!removed) return res.status(404).json({ error: 'Product not found' });
      return res.json({
        deleted: !removed.softArchived,
        archived: Boolean(removed.softArchived),
        id: removed.id,
        name: removed.name,
        orderRefs: removed.orderRefs || 0,
        message: removed.softArchived
          ? `"${removed.name}" is referenced by ${removed.orderRefs} historical order(s) and was safely archived from the storefront.`
          : `"${removed.name}" deleted permanently.`,
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message || 'Failed to delete product' });
    }
  },

  // Categories
  getCategories(_req, res) {
    return res.json(CategoryModel.findAll({ includeInactive: false }));
  },

  getAdminCategories(_req, res) {
    return res.json(CategoryModel.findAll({ includeInactive: true }));
  },

  createCategory(req, res) {
    const { name, description, icon, image, active } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    try {
      const created = CategoryModel.create({ name, description, icon, image, active });
      return res.status(201).json(created);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Category name already exists' });
      }
      return res.status(400).json({ error: err.message || 'Could not create category' });
    }
  },

  updateCategory(req, res) {
    try {
      const updated = CategoryModel.update(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Category not found' });
      return res.json(updated);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Category name conflicts with existing category' });
      }
      return res.status(400).json({ error: err.message || 'Could not update category' });
    }
  },

  deleteCategory(req, res) {
    try {
      const removed = CategoryModel.delete(req.params.id);
      if (!removed) return res.status(404).json({ error: 'Category not found' });
      return res.json({ deleted: true, id: removed.id, name: removed.name });
    } catch (err) {
      return res.status(err.status || 400).json({
        error: err.message || 'Cannot delete category',
        dependentProducts: err.dependentProducts,
      });
    }
  },

  // Product Customer Reviews
  getProductReviews(req, res) {
    const productId = Number(req.params.id);
    const rows = db
      .prepare('SELECT * FROM product_reviews WHERE product_id = ? ORDER BY id DESC')
      .all(productId);
    return res.json(
      rows.map((r) => ({
        id: `db-${r.id}`,
        name: r.author_name,
        rating: Number(r.rating),
        quote: r.comment,
        date: r.created_at,
      }))
    );
  },

  addProductReview(req, res) {
    const productId = Number(req.params.id);
    const product = ProductModel.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const { name, rating = 5, comment } = req.body || {};
    if (!name || !String(name).trim() || !comment || !String(comment).trim()) {
      return res.status(400).json({ error: 'Name and review comment are required' });
    }
    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));

    const result = db
      .prepare(
        'INSERT INTO product_reviews (product_id, author_name, rating, comment) VALUES (?, ?, ?, ?)'
      )
      .run(productId, String(name).trim(), cleanRating, String(comment).trim());

    // Recalculate product rating & review count cleanly
    const nextCount = Number(product.reviews || 0) + 1;
    const nextAvg =
      Math.round(
        ((Number(product.rating || 5) * Number(product.reviews || 0) + cleanRating) / nextCount) *
          10
      ) / 10;

    db.prepare('UPDATE products SET reviews = ?, rating = ? WHERE id = ?').run(
      nextCount,
      nextAvg,
      productId
    );

    const created = db
      .prepare('SELECT * FROM product_reviews WHERE id = ?')
      .get(Number(result.lastInsertRowid));

    return res.status(201).json({
      id: `db-${created.id}`,
      name: created.author_name,
      rating: Number(created.rating),
      quote: created.comment,
      date: created.created_at,
    });
  },
};
