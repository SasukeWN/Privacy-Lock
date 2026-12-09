import { useState, type FormEvent } from 'react';
import { ShieldLockIcon, XIcon } from '../shared/Icons.tsx';

interface PasswordModalProps {
  isOpen: boolean;
  fileName: string;
  incorrectPassword: boolean;
  onSubmit: (password: string) => void;
  onCancel: () => void;
}

export function PasswordModal({
  isOpen,
  fileName,
  incorrectPassword,
  onSubmit,
  onCancel,
}: PasswordModalProps) {
  const [password, setPassword] = useState('');

  if (!isOpen) {
    return null;
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!password) {
      return;
    }
    onSubmit(password);
    setPassword('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-password-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <ShieldLockIcon className="h-5 w-5" />
            </div>
            <div>
              <h2 id="pdf-password-modal-title" className="text-sm font-bold text-gray-900">
                PDF Terenkripsi Kata Sandi
              </h2>
              <p className="max-w-[240px] truncate text-xs text-gray-500">{fileName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Batal buka PDF"
            className="rounded-lg p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
          >
            <XIcon className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-gray-600">
          Masukkan kata sandi dokumen untuk mendekripsi secara lokal di memori browser. Kata sandi tidak pernah dikirim atau disimpan.
        </p>

        {incorrectPassword && (
          <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800">
            Kata sandi salah. Silakan coba lagi.
          </p>
        )}

        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Masukkan kata sandi PDF..."
          className="mt-3 w-full rounded-lg border border-gray-300 bg-[#FAFAFA] px-3 py-2 text-xs text-gray-900 focus:border-slate-500 focus:bg-white focus:outline-none"
        />

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={!password}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Buka PDF
          </button>
        </div>
      </form>
    </div>
  );
}
