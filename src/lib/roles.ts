import type { UserRole } from '../types/domain.ts';

export const ADMIN_ROLE_LABELS: Record<UserRole, string> = {
  traveler: 'Voyageur',
  owner: 'Propriétaire',
  agency: 'Agence immobilière',
  provider: 'Prestataire touristique',
  super_admin: 'Super administrateur',
  admin: 'Administrateur',
  manager: 'Gestionnaire',
  accountant: 'Comptable',
  customer_service: 'Service client',
  moderator: 'Modérateur',
};
