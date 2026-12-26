import React, { useCallback, useEffect, useState } from 'react';
import {
  FolderTree,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Upload,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { useStore } from '../../shared/contexts/StoreContext';
import ConfirmDialog from '../components/ConfirmDialog';
import {
  adminFetchCategories,
  adminCreateCategory,
  adminUpdateCategory,
  adminDeleteCategory,
  adminUploadImage,
  resolveAssetUrl,
} from '../../shared/api/api';

export default function Categories() {
  const { refreshProducts, notify } = useStore();
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  const [newForm, setNewForm] = useState({
    name: '',
    description: '',
    image: '',
    active: true,
  });
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({
    name: '',
    description: '',
    image: '',
    active: true,
  });
  const [creating, setCreating] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');

  const [confirmCat, setConfirmCat] = useState(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminFetchCategories();
      setCategories(Array.isArray(list) ? list : []);
    } catch (err) {
      notify(err.message || 'Could not load categories', 'info');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleUploadImage = async (e, target = 'new') => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const res = await adminUploadImage(file);
      if (target === 'edit') {
        setEditDraft((prev) => ({ ...prev, image: res.imageUrl }));
      } else {
        setNewForm((prev) => ({ ...prev, image: res.imageUrl }));
      }
      notify('Category image uploaded!');
    } catch (err) {
      notify(err.message || 'Image upload failed', 'info');
    } finally {
      setUploading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorBanner('');
    if (!newForm.name.trim()) return;
    setCreating(true);
    try {
      await adminCreateCategory(newForm);
      setNewForm({ name: '', description: '', image: '', active: true });
      await Promise.all([loadCategories(), refreshProducts()]);
      notify('Category created and synced to storefront!');
    } catch (err) {
      const msg = err.message || 'Could not create category';
      setErrorBanner(msg);
      notify(msg, 'info');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdate = async (id) => {
    setErrorBanner('');
    try {
      await adminUpdateCategory(id, editDraft);
      setEditingId(null);
      await Promise.all([loadCategories(), refreshProducts()]);
      notify('Category updated!');
    } catch (err) {
      const msg = err.message || 'Could not update category';
      setErrorBanner(msg);
      notify(msg, 'info');
    }
  };

  const toggleStatus = async (cat) => {
    setErrorBanner('');
    try {
      await adminUpdateCategory(cat.id, { active: !cat.active });
      await Promise.all([loadCategories(), refreshProducts()]);
      notify(
        cat.active
          ? `Archived category "${cat.name}" from homepage`
          : `Activated category "${cat.name}"`
      );
    } catch (err) {
      notify(err.message || 'Status update failed', 'info');
    }
  };

  const executeDelete = async () => {
    if (!confirmCat) return;
    setConfirmBusy(true);
    setErrorBanner('');
    try {
      await adminDeleteCategory(confirmCat.id);
      notify(`Deleted category "${confirmCat.name}"`, 'info');
      setConfirmCat(null);
      await Promise.all([loadCategories(), refreshProducts()]);
    } catch (err) {
      const msg = err.message || 'Cannot delete category';
      setErrorBanner(msg);
      notify(msg, 'info');
      setConfirmCat(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-white">
          Category Management ({categories.length})
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          Manage storefront departments, images, and visibility. Categories with assigned products
          are protected against accidental deletion.
        </p>
      </div>

      {errorBanner && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-400/35 text-xs text-rose-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Create Category Form */}
      <form
        onSubmit={handleCreate}
        className="glass-card rounded-2xl p-6 border border-white/10 grid grid-cols-1 md:grid-cols-12 gap-4 items-end"
      >
        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">
            Category Name *
          </label>
          <input
            type="text"
            required
            placeholder="e.g. Gaming Gear"
            value={newForm.name}
            onChange={(e) => setNewForm({ ...newForm, name: e.target.value })}
            className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="md:col-span-4">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">Description</label>
          <input
            type="text"
            placeholder="Short summary shown on homepage cards..."
            value={newForm.description}
            onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
            className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-sky-500"
          />
        </div>

        <div className="md:col-span-3">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5">
            Image URL (or Upload)
          </label>
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="/images/camera.jpg"
              value={newForm.image}
              onChange={(e) => setNewForm({ ...newForm, image: e.target.value })}
              className="w-full bg-[#0b1426] border border-white/10 rounded-xl px-3 py-2.5 text-xs text-white focus:outline-none focus:border-sky-500"
            />
            <label className="px-3 py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-bold inline-flex items-center cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5" />
              <input
                type="file"
                accept="image/*"
                disabled={uploading}
                onChange={(e) => handleUploadImage(e, 'new')}
                className="hidden"
              />
            </label>
          </div>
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
      {loading ? (
        <div className="glass-card rounded-2xl p-12 text-center text-sm text-slate-400">
          Loading categories...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {categories.map((cat) => {
            const isEditing = editingId === cat.id;
            return (
              <div
                key={cat.id}
                className={`glass-card rounded-2xl p-6 border flex flex-col justify-between gap-5 ${
                  cat.active ? 'border-white/10' : 'border-white/5 opacity-70'
                }`}
              >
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
                      onChange={(e) =>
                        setEditDraft({ ...editDraft, description: e.target.value })
                      }
                      placeholder="Category description..."
                      className="w-full bg-[#0b1426] border border-white/15 rounded-xl px-3.5 py-2 text-xs text-slate-200 resize-none"
                    />
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={editDraft.image}
                        onChange={(e) => setEditDraft({ ...editDraft, image: e.target.value })}
                        placeholder="Category image URL"
                        className="flex-1 bg-[#0b1426] border border-white/15 rounded-xl px-3 py-2 text-xs text-white"
                      />
                      <label className="px-3 py-2 rounded-xl bg-sky-500/20 text-sky-300 text-xs font-bold inline-flex items-center cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadImage(e, 'edit')}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editDraft.active}
                        onChange={(e) => setEditDraft({ ...editDraft, active: e.target.checked })}
                        className="w-4 h-4 rounded accent-[#b4f02e]"
                      />
                      <span>Active on Storefront</span>
                    </label>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleUpdate(cat.id)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#b4f02e] text-[#04101d] text-xs font-bold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" /> Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-white/10 text-slate-300 text-xs font-semibold cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" /> Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        {cat.image ? (
                          <img
                            src={resolveAssetUrl(cat.image)}
                            alt={cat.name}
                            className="w-11 h-11 rounded-xl object-cover border border-white/10"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/25 flex items-center justify-center text-sky-400">
                            <FolderTree className="w-5 h-5" />
                          </div>
                        )}
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full ${
                              cat.active
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : 'bg-slate-600/30 text-slate-300'
                            }`}
                          >
                            {cat.active ? 'Active' : 'Archived'}
                          </span>
                          <span className="text-xs font-mono text-slate-500">/{cat.slug}</span>
                        </div>
                      </div>
                      <h3 className="text-lg font-bold text-white pt-1">{cat.name}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {cat.description || 'Storefront product department.'}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-white/10 flex items-center justify-between">
                      <div className="text-xs text-slate-300">
                        <strong>{cat.productCount ?? 0}</strong> products •{' '}
                        <span className="text-slate-400">{cat.totalStock ?? 0} units</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleStatus(cat)}
                          title={cat.active ? 'Archive category' : 'Activate category'}
                          className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
                        >
                          {cat.active ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5 text-[#b4f02e]" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(cat.id);
                            setEditDraft({
                              name: cat.name,
                              description: cat.description || '',
                              image: cat.image || '',
                              active: Boolean(cat.active),
                            });
                          }}
                          className="p-2 rounded-lg bg-white/5 hover:bg-sky-500/20 text-slate-300 hover:text-sky-300 cursor-pointer"
                          title="Edit category"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCat(cat)}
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
      )}

      <ConfirmDialog
        open={Boolean(confirmCat)}
        title={`Delete category "${confirmCat?.name}"?`}
        description={
          (confirmCat?.productCount || 0) > 0
            ? `This category currently has ${confirmCat.productCount} assigned product(s). Deletion will be blocked unless products are reassigned — consider archiving the category instead.`
            : 'This empty category will be permanently deleted from the catalog.'
        }
        confirmLabel="Delete Category"
        busy={confirmBusy}
        onCancel={() => setConfirmCat(null)}
        onConfirm={executeDelete}
      />
    </div>
  );
}
