/** Relation entre moi et un autre utilisateur, vue depuis mon compte. */
export type Relation = 'none' | 'sent' | 'received' | 'friends';

/** Résultat de la recherche d'utilisateurs (jamais d'email). */
export interface UserSearchResult {
  id: string;
  name: string;
  relation: Relation;
}

/** Un ami, ou une invitation (envoyée / reçue) avec la personne concernée. */
export interface FriendItem {
  friendshipId: string;
  id: string;
  name: string;
  createdAt: string;
}

export interface FriendsOverview {
  friends: FriendItem[];
  incoming: FriendItem[];
  outgoing: FriendItem[];
}
