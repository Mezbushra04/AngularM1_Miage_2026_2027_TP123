/** Un ami a déposé une piste publique ou partagé une piste privée avec moi. */
export interface NotificationEvent {
  type: 'public' | 'shared';
  /** « recording » quand l'élément partagé est un enregistrement de session. */
  kind?: 'track' | 'recording';
  trackId: string;
  title: string;
  ownerName: string;
  /** Date ISO de l'événement (dépôt ou partage). */
  at: string;
}

/** Une invitation d'ami reçue et pas encore traitée. */
export interface NotificationInvitation {
  friendshipId: string;
  userId: string;
  name: string;
  at: string;
}

export interface NotificationsResponse {
  invitations: NotificationInvitation[];
  events: NotificationEvent[];
  /** Demandes de cours en attente de ma réponse (professeur). */
  pendingAppointments?: number;
}
