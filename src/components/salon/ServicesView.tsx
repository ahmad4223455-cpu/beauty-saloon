import React, { useState } from 'react';
import {
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType, storage } from '../../firebase';
import { useApp } from '../../context/AppContext';
import { DEFAULT_SERVICES } from '../../data/defaultServices';
import type { Salon, Service } from '../../types';
import { formatPKR, generateId } from '../../utils/format';

interface ServicesViewProps {
  salon: Salon;
  services: Service[];
  onRefresh: () => Promise<void>;
}

export function ServicesView({ salon, services, onRefresh }: ServicesViewProps) {
  const { t, language } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Service | null>(null);
  const [name, setName] = useState('');
  const [nameUr, setNameUr] = useState('');
  const [category, setCategory] = useState('Skincare');
  const [price, setPrice] = useState(1500);
  const [discount, setDiscount] = useState(0);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [imageUrl, setImageUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setNameUr('');
    setCategory('Skincare');
    setPrice(1500);
    setDiscount(0);
    setDurationMinutes(45);
    setImageUrl('');
    setModalOpen(true);
  };

  const openEdit = (svc: Service) => {
    setEditing(svc);
    setName(svc.name);
    setNameUr(svc.nameUr || '');
    setCategory(svc.category);
    setPrice(svc.price);
    setDiscount(svc.discount);
    setDurationMinutes(svc.durationMinutes);
    setImageUrl(svc.imageUrl || '');
    setModalOpen(true);
  };

  const handleLoadDefaults = async () => {
    setSeeding(true);
    try {
      const existingNames = new Set(services.map((s) => s.name.toLowerCase()));
      const batch = writeBatch(db);
      let count = 0;
      for (const item of DEFAULT_SERVICES) {
        if (existingNames.has(item.name.toLowerCase())) continue;
        const id = generateId('svc');
        batch.set(doc(db, 'salons', salon.id, 'services', id), {
          salonId: salon.id,
          name: item.name,
          nameUr: item.nameUr,
          category: item.category,
          price: item.price,
          discount: item.discount,
          durationMinutes: item.durationMinutes,
          imageUrl: item.imageUrl || '',
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        count++;
      }
      if (count > 0) {
        await batch.commit();
        await onRefresh();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/services`);
    } finally {
      setSeeding(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const storageRef = ref(storage, `salons/${salon.id}/services/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(storageRef, file);
      const url = await getDownloadURL(storageRef);
      setImageUrl(url);
    } catch (err) {
      console.error('Storage upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editing) {
        await updateDoc(doc(db, 'salons', salon.id, 'services', editing.id), {
          name: name.trim(),
          nameUr: nameUr.trim(),
          category: category.trim(),
          price: Number(price) || 0,
          discount: Number(discount) || 0,
          durationMinutes: Math.max(5, Number(durationMinutes) || 30),
          imageUrl: imageUrl.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = generateId('svc');
        await setDoc(doc(db, 'salons', salon.id, 'services', id), {
          salonId: salon.id,
          name: name.trim(),
          nameUr: nameUr.trim(),
          category: category.trim(),
          price: Number(price) || 0,
          discount: Number(discount) || 0,
          durationMinutes: Math.max(5, Number(durationMinutes) || 30),
          imageUrl: imageUrl.trim(),
          isActive: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/services`);
    }
  };

  const toggleActive = async (svc: Service) => {
    try {
      await updateDoc(doc(db, 'salons', salon.id, 'services', svc.id), {
        isActive: !svc.isActive,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}/services/${svc.id}`);
    }
  };

  const removeService = async (svc: Service) => {
    if (!window.confirm(`Delete service "${svc.name}"?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'services', svc.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/services/${svc.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">{t.services}</h2>
          <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">
            All prices are editable exclusively for {salon.name}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleLoadDefaults()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#3B1D5E] dark:border-[#D4AF56] text-[#3B1D5E] dark:text-[#D4AF56] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#241934]"
          >
            <Download className="w-3.5 h-3.5" />
            {seeding ? 'Loading...' : t.loadDefaults}
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg"
          >
            <Plus className="w-4 h-4" />
            Add Service
          </button>
        </div>
      </div>

      {services.length === 0 ? (
        <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-12 text-center space-y-4">
          <p className="text-sm text-[#5A4E6E] dark:text-[#B9AFC8]">
            Load the 14 preconfigured Pakistani salon services (Facial, Bridal Makeup, Hair Rebonding, Mehndi, etc.) in one click.
          </p>
          <button
            type="button"
            onClick={() => void handleLoadDefaults()}
            className="px-5 py-2.5 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg"
          >
            {t.loadDefaults}
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {services.map((svc) => (
            <div
              key={svc.id}
              className={`bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden flex flex-col ${
                !svc.isActive ? 'opacity-60' : ''
              }`}
            >
              {svc.imageUrl ? (
                <img
                  src={svc.imageUrl}
                  alt={svc.name}
                  referrerPolicy="no-referrer"
                  className="h-36 w-full object-cover"
                />
              ) : (
                <div className="h-24 w-full bg-[#F1EBF8] dark:bg-[#221732] flex items-center justify-center text-xs font-display-serif text-[#3B1D5E] dark:text-[#D4AF56] font-bold">
                  {svc.category}
                </div>
              )}
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">{language === 'ur' && svc.nameUr ? svc.nameUr : svc.name}</h3>
                  <p className="text-[11px] text-[#6B5F7E] dark:text-[#9D92B0] mt-0.5">
                    {svc.category} · {svc.durationMinutes} min
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#F0EAF7] dark:border-[#261B36]">
                  <div>
                    <span className="text-sm font-bold tabular-nums text-[#3B1D5E] dark:text-[#D4AF56]">
                      {formatPKR(svc.price)}
                    </span>
                    {svc.discount > 0 && (
                      <span className="block text-[10px] text-[#9E7822] tabular-nums">
                        Discount: {formatPKR(svc.discount)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void toggleActive(svc)}
                      className="px-2 py-1 text-[10px] font-medium border border-[#E6DFEE] dark:border-[#342648] rounded"
                    >
                      {svc.isActive ? 'On' : 'Off'}
                    </button>
                    <button type="button" onClick={() => openEdit(svc)} className="p-1.5 hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" onClick={() => void removeService(svc)} className="p-1.5 text-[#9F1239] hover:bg-[#FDF2F4] dark:hover:bg-[#2A1219] rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display-serif text-2xl font-bold">{editing ? 'Edit Service' : 'Add Service'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block mb-1 font-medium">Service Name (English)</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              </div>
              <div>
                <label className="block mb-1 font-medium">Service Name (Urdu)</label>
                <input value={nameUr} onChange={(e) => setNameUr(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-medium">Category</label>
                  <input required value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Duration (min)</label>
                  <input type="number" min={5} value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block mb-1 font-medium">Price (PKR)</label>
                  <input type="number" min={0} required value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </div>
                <div>
                  <label className="block mb-1 font-medium">Discount (PKR)</label>
                  <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </div>
              </div>
              <div>
                <label className="block mb-1 font-medium">Service Image (Upload or URL)</label>
                <div className="flex gap-2">
                  <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://..." className="flex-1 px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                  <label className="inline-flex items-center gap-1 px-3 py-2 border border-[#DDD4E8] dark:border-[#342648] rounded-lg cursor-pointer hover:bg-[#F1EBF8]">
                    <Upload className="w-3.5 h-3.5" />
                    {uploading ? '...' : 'File'}
                    <input type="file" accept="image/*" onChange={(e) => void handleImageUpload(e)} className="hidden" />
                  </label>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#DDD4E8] dark:border-[#342648] rounded-lg">{t.cancel}</button>
                <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">{t.save}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
