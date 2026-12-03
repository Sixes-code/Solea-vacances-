import React, { useEffect, useState } from 'react';
import { ExternalLink, Mail, MessageCircle, Settings, X } from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/whatsapp.ts';

interface WhatsAppAssistantProps {
  whatsappNumber?: string;
  contactEmail?: string;
  contextTitle?: string;
  isAdmin?: boolean;
  onOpenAdminSettings: () => void;
}

const QUICK_TOPICS = [
  {
    id: 'stay',
    label: 'Trouver une location',
    message: 'Bonjour SoleaVacances, je recherche une location de vacances et souhaiterais vos recommandations.',
  },
  {
    id: 'booking',
    label: 'Suivi de réservation',
    message: 'Bonjour SoleaVacances, j’ai une question concernant une réservation ou des disponibilités.',
  },
  {
    id: 'owner',
    label: 'Publier un logement',
    message: 'Bonjour SoleaVacances, je suis propriétaire ou agence et je souhaite publier un logement.',
  },
  {
    id: 'services',
    label: 'Services & excursions',
    message: 'Bonjour SoleaVacances, je souhaite organiser un transfert, une location de voiture ou une excursion.',
  },
];

export const WhatsAppAssistant: React.FC<WhatsAppAssistantProps> = ({
  whatsappNumber,
  contactEmail,
  contextTitle,
  isAdmin,
  onOpenAdminSettings,
}) => {
  const [open, setOpen] = useState(false);
  const [selectedTopic, setSelectedTopic] = useState<string>('stay');
  const [customMessage, setCustomMessage] = useState<string>(QUICK_TOPICS[0].message);

  useEffect(() => {
    if (contextTitle) {
      setCustomMessage(
        `Bonjour SoleaVacances, je souhaite des informations concernant "${contextTitle}".`
      );
    }
  }, [contextTitle]);

  const handleSelectTopic = (topicId: string) => {
    setSelectedTopic(topicId);
    const found = QUICK_TOPICS.find((t) => t.id === topicId);
    if (found) {
      setCustomMessage(found.message);
    }
  };

  const waUrl = buildWhatsAppUrl(whatsappNumber, customMessage);

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Assistant WhatsApp SoleaVacances"
          className="w-[340px] max-w-[calc(100vw-2.5rem)] bg-white border border-slate-200 rounded-2xl shadow-xl overflow-hidden"
        >
          <div className="bg-[#0F172A] text-white px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center shrink-0">
                <MessageCircle className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">Assistant WhatsApp</p>
                <p className="text-[11px] text-slate-300 truncate">
                  {waUrl && whatsappNumber ? whatsappNumber : 'Conseiller SoleaVacances'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Fermer l’assistant WhatsApp"
              className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 text-xs">
            <p className="text-slate-600 leading-relaxed">
              Sélectionnez votre demande pour démarrer une discussion directe sur WhatsApp :
            </p>

            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  onClick={() => handleSelectTopic(topic.id)}
                  className={`px-2.5 py-2 rounded-lg border text-left text-[11px] font-medium transition-colors cursor-pointer ${
                    selectedTopic === topic.id
                      ? 'bg-emerald-50 border-emerald-600 text-emerald-900'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {topic.label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="wa-assistant-msg" className="block text-[11px] font-medium text-slate-700 mb-1">
                Votre message
              </label>
              <textarea
                id="wa-assistant-msg"
                rows={3}
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs text-slate-900 focus:outline-none focus:border-emerald-600"
              />
            </div>

            {waUrl ? (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                Démarrer sur WhatsApp
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            ) : (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-2 text-amber-900">
                <p className="text-[11px] leading-relaxed">
                  Le numéro WhatsApp officiel de la plateforme n’est pas encore renseigné dans les paramètres.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenAdminSettings();
                  }}
                  className="w-full py-2 px-3 bg-[#0F172A] hover:bg-[#0284C7] text-white text-[11px] font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {isAdmin ? 'Configurer le numéro WhatsApp' : 'Configurer via Administration'}
                </button>
              </div>
            )}

            {contactEmail && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>Contact e-mail :</span>
                <a
                  href={`mailto:${contactEmail}`}
                  className="inline-flex items-center gap-1 font-semibold text-[#0284C7] hover:underline truncate"
                >
                  <Mail className="w-3 h-3 shrink-0" />
                  {contactEmail}
                </a>
              </div>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl shadow-lg inline-flex items-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
      >
        <MessageCircle className="w-4 h-4" />
        Assistant WhatsApp
      </button>
    </div>
  );
};
