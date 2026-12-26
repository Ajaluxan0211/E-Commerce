import db from '../config/database.js';
import { ProductModel } from '../models/Product.js';
import { CategoryModel } from '../models/Category.js';

export const productController = {
  async getProducts(req, res) {
    const { category, brand, search } = req.query;
    const products = await ProductModel.findAll({ category, brand, search });
    return res.json(products);
  },

  async getProductById(req, res) {
    const product = await ProductModel.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    return res.json(product);
  },

  async validateCart(req, res) {
    const { items = [] } = req.body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ valid: false, error: 'Your cart is empty', items: [] });
    }

    const settingsRow = await db.get(
      "SELECT value FROM site_settings WHERE key = 'currency_symbol'"
    );
    const sym = settingsRow?.value || '$';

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

      const dbProd = item.id ? await ProductModel.findById(item.id) : null;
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
          `Price for "${dbProd.name}" updated from ${sym}${Number(item.price).toFixed(2)} to ${sym}${Number(dbProd.price).toFixed(2)} — please review your updated order total.`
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

  async getAdminProducts(req, res) {
    const { category, brand, search, status = 'all' } = req.query || {};
    let list = await ProductModel.findAll({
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
      const threshRow = await db.get(
        "SELECT value FROM site_settings WHERE key = 'low_stock_threshold'"
      );
      const thresh = Math.max(1, Number(threshRow?.value) || 10);
      list = list.filter((p) => !p.archived && p.stock > 0 && p.stock <= thresh);
    }
    return res.json(list);
  },

  async createProduct(req, res) {
    const { name, price } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Product name is required' });
    }
    if (price === undefined || price === null || Number.isNaN(Number(price)) || Number(price) <= 0) {
      return res.status(400).json({ error: 'A valid product price greater than 0 is required' });
    }
    try {
      const created = await ProductModel.create(req.body, req.user);
      return res.status(201).json(created);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed: products.sku')) {
        return res.status(409).json({ error: 'A product with this SKU already exists' });
      }
      return res.status(err.status || 400).json({ error: err.message || 'Failed to create product' });
    }
  },

  async updateProduct(req, res) {
    try {
      const updated = await ProductModel.update(req.params.id, req.body || {}, req.user);
      if (!updated) return res.status(404).json({ error: 'Product not found' });
      return res.json(updated);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE constraint failed: products.sku')) {
        return res.status(409).json({ error: 'A product with this SKU already exists' });
      }
      return res.status(err.status || 400).json({ error: err.message || 'Failed to update product' });
    }
  },

  async deleteProduct(req, res) {
    try {
      const removed = await ProductModel.delete(req.params.id, {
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
  async getCategories(_req, res) {
    return res.json(await CategoryModel.findAll({ includeInactive: false }));
  },

  async getAdminCategories(_req, res) {
    return res.json(await CategoryModel.findAll({ includeInactive: true }));
  },

  async createCategory(req, res) {
    const { name, description, icon, image, active } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    try {
      const created = await CategoryModel.create({ name, description, icon, image, active });
      return res.status(201).json(created);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Category name already exists' });
      }
      return res.status(400).json({ error: err.message || 'Could not create category' });
    }
  },

  async updateCategory(req, res) {
    try {
      const updated = await CategoryModel.update(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Category not found' });
      return res.json(updated);
    } catch (err) {
      if (String(err.message || '').includes('UNIQUE')) {
        return res.status(409).json({ error: 'Category name conflicts with existing category' });
      }
      return res.status(400).json({ error: err.message || 'Could not update category' });
    }
  },

  async deleteCategory(req, res) {
    try {
      const removed = await CategoryModel.delete(req.params.id);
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
  async getProductReviews(req, res) {
    const productId = Number(req.params.id);
    const rows = await db.all(
      'SELECT * FROM product_reviews WHERE product_id = ? ORDER BY id DESC',
      productId
    );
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

  async addProductReview(req, res) {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return res.status(400).json({ error: 'Invalid product ID' });
    }
    const product = await ProductModel.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found' });

    const { name, rating = 5, comment } = req.body || {};
    const cleanName = String(name || '').trim();
    const cleanComment = String(comment || '').trim();
    if (cleanName.length < 2 || cleanComment.length < 3) {
      return res
        .status(400)
        .json({ error: 'Reviewer name (2+ chars) and review comment (3+ chars) are required' });
    }
    if (cleanName.length > 80 || cleanComment.length > 1500) {
      return res
        .status(400)
        .json({ error: 'Reviewer name (max 80 chars) or comment (max 1500 chars) is too long' });
    }
    const cleanRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));

    const created = await db.transaction(async (tx) => {
      const freshProd = await tx.get(
        'SELECT rating, reviews FROM products WHERE id = ?',
        productId
      );
      const prevReviews = Math.max(0, Number(freshProd?.reviews ?? product.reviews ?? 0));
      const prevRating = Number(freshProd?.rating ?? product.rating ?? 5);

      const result = await tx.run(
        'INSERT INTO product_reviews (product_id, author_name, rating, comment) VALUES (?, ?, ?, ?)',
        productId,
        cleanName,
        cleanRating,
        cleanComment
      );

      const nextCount = prevReviews + 1;
      const nextAvg =
        Math.round(((prevRating * prevReviews + cleanRating) / nextCount) * 10) / 10;

      await tx.run(
        'UPDATE products SET reviews = ?, rating = ? WHERE id = ?',
        nextCount,
        nextAvg,
        productId
      );

      return tx.get(
        'SELECT * FROM product_reviews WHERE id = ?',
        Number(result.lastInsertRowid)
      );
    });

    return res.status(201).json({
      id: `db-${created.id}`,
      name: created.author_name,
      rating: Number(created.rating),
      quote: created.comment,
      date: created.created_at,
    });
  },
};
