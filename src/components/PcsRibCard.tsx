import React, { useState } from 'react';
import { Building2, Check, Copy, Landmark, Settings } from 'lucide-react';
import type { PcsBankAccount } from '../types/domain.ts';

interface PcsRibCardProps {
  account?: PcsBankAccount;
  referenceCode?: string;
  amountLabel?: string;
  dueDateLabel?: string;
  compact?: boolean;
  showSteps?: boolean;
  onOpenAdminSettings?: () => void;
}

export const PcsRibCard: React.FC<PcsRibCardProps> = ({
  account,
  referenceCode,
  amountLabel,
  dueDateLabel,
  compact = false,
  showSteps = true,
  onOpenAdminSettings,
}) => {
  const [copiedField, setCopiedField] = useState<'iban' | 'bic' | 'ref' | null>(null);

  const handleCopy = async (field: 'iban' | 'bic' | 'ref', value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard blocked in restricted context; ignore gracefully
    }
  };

  const hasRibDetails = Boolean(account && (account.iban?.trim() || account.accountHolder?.trim()));

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {showSteps && (
        <div className="bg-slate-50 border-b border-slate-200 p-4 sm:p-5">
          <p className="text-xs font-semibold text-[#0284C7] mb-3">
            Fonctionnement simplifié du règlement par virement bancaire (PCS)
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
              <p className="font-semibold text-slate-900">1. Réservation &amp; Acompte 35 %</p>
              <p className="text-slate-600 leading-relaxed">
                Sélectionnez votre logement et vos dates : l’acompte de 35 % est calculé automatiquement.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
              <p className="font-semibold text-slate-900">2. Virement vers le RIB PCS</p>
              <p className="text-slate-600 leading-relaxed">
                Effectuez votre virement bancaire (PCS) sur le RIB ci-dessous en indiquant la référence de dossier.
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-1">
              <p className="font-semibold text-slate-900">3. Confirmation &amp; Solde 65 % (J-15)</p>
              <p className="text-slate-600 leading-relaxed">
                Confirmation envoyée par e-mail après vérification. Solde de 65 % au plus tard 15 jours avant l’arrivée.
              </p>
            </div>
          </div>
        </div>
      )}

      <div className={compact ? 'p-4 space-y-3 text-xs' : 'p-5 sm:p-6 space-y-4 text-xs'}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#0F172A] text-white flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </div>
            <div>
              <p className="font-semibold text-sm text-slate-900">
                RIB officiel — Virement bancaire (PCS)
              </p>
              <p className="text-[11px] text-slate-500">
                {account?.bankName || 'Compte PCS'}
                {account?.domiciliation ? ` · ${account.domiciliation}` : ''}
              </p>
            </div>
          </div>

          {amountLabel && (
            <div className="text-right tabular-nums">
              <p className="text-[11px] text-slate-500">Montant à virer</p>
              <p className="text-sm font-bold text-[#0284C7]">{amountLabel}</p>
            </div>
          )}
        </div>

        {referenceCode && (
          <div className="bg-sky-50 border border-sky-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-sky-800">Libellé / Référence obligatoire à indiquer sur le virement :</p>
              <p className="font-mono text-sm font-bold text-slate-900 mt-0.5">{referenceCode}</p>
              {dueDateLabel && (
                <p className="text-[11px] text-sky-900 mt-0.5 tabular-nums">{dueDateLabel}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => handleCopy('ref', referenceCode)}
              className="px-2.5 py-1.5 bg-white border border-sky-300 text-sky-900 font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              {copiedField === 'ref' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedField === 'ref' ? 'Copié' : 'Copier réf.'}
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] text-slate-500">Titulaire du compte</p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {account?.accountHolder?.trim() || 'À renseigner dans Administration → Paramètres'}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] text-slate-500 flex items-center gap-1">
              <Building2 className="w-3 h-3" />
              Établissement / Compte
            </p>
            <p className="font-semibold text-slate-900 mt-0.5">
              {account?.bankName?.trim() || 'Compte PCS'}
            </p>
          </div>
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
            <p className="text-[11px] text-emerald-800">Type de paiement</p>
            <p className="font-semibold text-emerald-900 mt-0.5 uppercase">
              {account?.paymentType?.trim() || 'INSTANTANÉ'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8 bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">IBAN (Relevé d’Identité Bancaire PCS)</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5 break-all tabular-nums">
                {account?.iban?.trim() || 'Non renseigné'}
              </p>
            </div>
            {account?.iban?.trim() && (
              <button
                type="button"
                onClick={() => handleCopy('iban', account.iban.replace(/\s+/g, ''))}
                className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-800 font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedField === 'iban' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedField === 'iban' ? 'Copié' : 'Copier'}
              </button>
            )}
          </div>

          <div className="sm:col-span-4 bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] text-slate-500">Code BIC / SWIFT</p>
              <p className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                {account?.bic?.trim() || 'Non renseigné'}
              </p>
            </div>
            {account?.bic?.trim() && (
              <button
                type="button"
                onClick={() => handleCopy('bic', account.bic)}
                className="px-2.5 py-1.5 bg-white border border-slate-300 text-slate-800 font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedField === 'bic' ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedField === 'bic' ? 'Copié' : 'Copier'}
              </button>
            )}
          </div>
        </div>

        {(account?.bankCode || account?.branchCode || account?.accountNumber || account?.ribKey) && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-3 tabular-nums">
            <div>
              <p className="text-[11px] text-slate-500">Code Banque</p>
              <p className="font-mono font-semibold text-slate-900">{account.bankCode || '—'}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Code Guichet</p>
              <p className="font-mono font-semibold text-slate-900">{account.branchCode || '—'}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">N° de compte</p>
              <p className="font-mono font-semibold text-slate-900">{account.accountNumber || '—'}</p>
            </div>
            <div>
              <p className="text-[11px] text-slate-500">Clé RIB</p>
              <p className="font-mono font-semibold text-slate-900">{account.ribKey || '—'}</p>
            </div>
          </div>
        )}

        {!hasRibDetails && onOpenAdminSettings && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-amber-900">
              Saisissez votre Titulaire, IBAN, BIC et RIB du compte PCS pour l’afficher identiquement aux clients.
            </p>
            <button
              type="button"
              onClick={onOpenAdminSettings}
              className="px-3 py-1.5 bg-[#0F172A] hover:bg-[#0284C7] text-white text-[11px] font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Settings className="w-3.5 h-3.5" />
              Renseigner mon RIB PCS
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
