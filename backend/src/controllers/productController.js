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

  createProduct(req, res) {
    const { name, price } = req.body || {};
    if (!name || price === undefined || price === null || Number.isNaN(Number(price))) {
      return res.status(400).json({ error: 'Product name and valid price are required' });
    }
    const created = ProductModel.create(req.body);
    return res.status(201).json(created);
  },

  updateProduct(req, res) {
    const updated = ProductModel.update(req.params.id, req.body || {});
    if (!updated) return res.status(404).json({ error: 'Product not found' });
    return res.json(updated);
  },

  deleteProduct(req, res) {
    const removed = ProductModel.delete(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Product not found' });
    return res.json({ deleted: true, id: removed.id, name: removed.name });
  },

  // Categories
  getCategories(_req, res) {
    return res.json(CategoryModel.findAll());
  },

  createCategory(req, res) {
    const { name, description, icon } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    try {
      const created = CategoryModel.create({ name, description, icon });
      return res.status(201).json(created);
    } catch {
      return res.status(409).json({ error: 'Category name already exists' });
    }
  },

  updateCategory(req, res) {
    try {
      const updated = CategoryModel.update(req.params.id, req.body || {});
      if (!updated) return res.status(404).json({ error: 'Category not found' });
      return res.json(updated);
    } catch {
      return res.status(409).json({ error: 'Category name conflicts with existing category' });
    }
  },

  deleteCategory(req, res) {
    const removed = CategoryModel.delete(req.params.id);
    if (!removed) return res.status(404).json({ error: 'Category not found' });
    return res.json({ deleted: true, id: removed.id, name: removed.name });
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
