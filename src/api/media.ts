// /api/media - VirtuMedia: photos, videos and quotes that employees share, with likes and comments
import { api } from '../lib/api';

export interface MediaComment {
  id: number;
  body: string;
  createdAt: string;
  author: { id: number; name: string };
  canDelete: boolean;
}

export interface MediaPost {
  id: number;
  kind: 'text' | 'quote' | 'photo' | 'video';
  body: string;
  createdAt: string;
  author: { id: number; name: string; jobTitle: string | null };
  hasMedia: boolean;
  mediaMime: string | null;
  mediaName: string | null;
  likeCount: number;
  likedByMe: boolean;
  canDelete: boolean;
  comments: MediaComment[];
}

export const list = () => api.get<MediaPost[]>('/media').then((r) => r.data);
export const createPost = (form: FormData) => api.post<MediaPost>('/media', form).then((r) => r.data);
export const remove = (id: number) => api.delete(`/media/${id}`).then(() => undefined);
export const toggleLike = (id: number) => api.post<{ liked: boolean; likeCount: number }>(`/media/${id}/like`).then((r) => r.data);
export const addComment = (id: number, body: string) => api.post<MediaComment>(`/media/${id}/comments`, { body }).then((r) => r.data);
export const removeComment = (id: number) => api.delete(`/media/comments/${id}`).then(() => undefined);
export const mediaFile = (id: number) => api.get<Blob>(`/media/${id}/file`, { responseType: 'blob' }).then((r) => r.data);
