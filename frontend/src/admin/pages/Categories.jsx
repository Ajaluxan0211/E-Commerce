import React, { useState } from 'react';
import { FolderTree, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import {
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
} from '../../services/api';

export default function Categories() {
  const { categories, refreshProducts, notify } = useStore();

  const [newForm, setNewForm] = useState({ name: '', description: '' });
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({ name: '', description: '' });
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newForm.name.trim()) return;
    setCreating(true);
    try {
      await adminCreateCategory(newForm);
      setNewForm({ name: '', description: '' });
      await refreshProducts();
      notify('Category created and synced to Storefront filters!');
    } catch (err) {
      notify(err.message || 'Could not create category', 'info');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (id) => {
    try {
      await adminUpdateCategory(id, editDraft);
      setEditingId(null);
      await refreshProducts();
      notify('Category updated!');
    } catch (err) {
      notify(err.message || 'Could not update category', 'info');
    }
  };

  const handleDelete = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await adminDeleteCategory(cat.id);
      await refreshProducts();
      notify(`Removed category "${cat.name}"`, 'info');
    } catch (err) {
      notify(err.message || 'Could not delete category', 'info');
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Category Management ({categories.length})
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Organize storefront departments. Renaming a category automatically updates assigned
          products.
        </p>
      </div>

      {/* Create Category Form */}
      <form
        onSubmit={handleCreate}
        className="glass-card rounded-2xl p-6 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
      >
        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">
            New Category Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Gaming Gear"
            value={newForm.name}
            onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
            className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="md:col-span-6">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">Description</label>
          <input
            type="text"
            placeholder="Short summary of products in this department..."
            value={newForm.description}
            onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
            className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="md:col-span-2">
          <button
            type="submit"
            disabled={creating}
            className="w-full py-2.5 px-4 rounded-xl bg-[#b4f02e] hover:bg-[#c6f84d] text-[#04101d] font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" /> Add
          </button>
        </div>
      </form>

      {/* Categories Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {categories.map((cat) => {
          const isEditing = editingId === cat.id;
          return (
            <div key={cat.id} className="glass-card rounded-2xl p-6 flex flex-col justify-between gap-5">
              {isEditing ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={editDraft.name}
                    onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                    className="w-full bg-[#0b1426] border border-sky-500 rounded-xl px-3.5 py-2 text-sm font-bold text-white"
                  />
                  <textarea
                    rows="2"
                    value={editDraft.description}
                    onChange={(e) => setEditDraft({ ...editDraft, description: e.target.value })}
                    className="w-full bg-[#0b1426] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-slate-200 resize-none"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleUpdate(cat.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#b4f02e] text-[#04101d] text-xs font-bold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" /> Save
                    </button>
                    <button
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400">
                        <FolderTree className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-mono text-slate-500">/{cat.slug}</span>
                    </div>
                    <h3 className="text-lg font-bold text-white pt-1">{cat.name}</h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      {cat.description || 'Active storefront product category.'}
                    </p>
                  </div>

                  <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                    <div className="text-xs text-slate-300">
                      <strong>{cat.productCount ?? 0}</strong> products •{' '}
                      <span className="text-slate-400">{cat.totalStock ?? 0} units</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setEditingId(cat.id);
                          setEditDraft({ name: cat.name, description: cat.description || '' });
                        }}
                        className="p-2 rounded-lg bg-white/5 hover:bg-sky-500/20 text-slate-300 hover:text-sky-300 cursor-pointer"
                        title="Edit category"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(cat)}
                        className="p-2 rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 cursor-pointer"
                        title="Delete category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
