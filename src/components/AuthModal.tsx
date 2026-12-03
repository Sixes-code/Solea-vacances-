import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { PublicUser } from '../types/domain.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated: (user: PublicUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [accountType, setAccountType] = useState<'traveler' | 'owner' | 'agency'>('traveler');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login'
          ? { email, password }
          : { email, password, firstName, lastName, phone, accountType, companyName };

      const res = await apiRequest<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erreur d’authentification.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSession = async (profile: 'traveler' | 'owner') => {
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/demo-session', {
        method: 'POST',
        body: JSON.stringify({ profile }),
      });
      setAuthToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-5 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="text-lg font-semibold text-slate-900">
            {mode === 'login' ? 'Connexion à votre espace' : 'Créer un compte SoleaVacances'}
          </h2>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-700 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 rounded-md cursor-pointer ${mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Se connecter
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 rounded-md cursor-pointer ${mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Créer un compte
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-2">
                <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} placeholder="Prénom" className="px-3 py-2 border border-slate-300 rounded-lg" />
                <input required value={lastName} onChange={(e) => setLastName(e.target.value)} placeholder="Nom" className="px-3 py-2 border border-slate-300 rounded-lg" />
              </div>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Téléphone (optionnel)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              <select
                value={accountType}
                onChange={(e) => setAccountType(e.target.value as 'traveler' | 'owner' | 'agency')}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-xs font-medium"
              >
                <option value="traveler">Compte Voyageur (réservations, avis, favoris)</option>
                <option value="owner">Compte Propriétaire particulier</option>
                <option value="agency">Compte Agence immobilière / touristique</option>
              </select>
              {accountType === 'agency' && (
                <input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Nom de l’agence" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
              )}
            </>
          )}

          <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Adresse e-mail" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
          <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Mot de passe" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />

          {error && <p className="text-xs text-rose-700 bg-rose-50 p-2 rounded-lg">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {loading ? 'Traitement...' : mode === 'login' ? 'Connexion' : 'Créer mon compte'}
          </button>
        </form>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <p className="text-[11px] text-slate-500">Accès rapide de démonstration :</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleDemoSession('traveler')}
              className="py-2 px-2.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
            >
              Voyageur (Camille)
            </button>
            <button
              type="button"
              onClick={() => handleDemoSession('owner')}
              className="py-2 px-2.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer"
            >
              Agence St-François
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
