// VirtuMedia: a small internal feed where employees share photos, videos and quotes
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Heart, MessageCircle, Quote, Send, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import * as mediaApi from '../../api/media';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState, ErrorMessage } from '../../components/ui/Feedback';
import { PageHeader } from '../../components/ui/PageHeader';
import { Loading } from '../../components/ui/Spinner';
import { errorMessage } from '../../lib/api';
import { fmtDateTime } from '../../lib/format';

const PHOTO_MAX = 5 * 1024 * 1024;
const VIDEO_MAX = 20 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,video/mp4,video/webm';

const initials = (name: string) => name.split(' ').map((w) => w[0] ?? '').join('').slice(0, 2).toUpperCase();

export default function VirtuMedia() {
  const qc = useQueryClient();
  const { data: posts = [], isLoading, error } = useQuery({ queryKey: ['media', 'feed'], queryFn: mediaApi.list });

  const [text, setText] = useState('');
  const [asQuote, setAsQuote] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [composeError, setComposeError] = useState<string | null>(null);

  // the preview is revoked when the file changes or the page closes
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const share = useMutation({
    mutationFn: () => {
      const form = new FormData();
      form.append('kind', asQuote ? 'quote' : 'text');
      form.append('body', text.trim());
      if (file) form.append('file', file);
      return mediaApi.createPost(form);
    },
    onSuccess: () => {
      setText('');
      setAsQuote(false);
      setFile(null);
      void qc.invalidateQueries({ queryKey: ['media', 'feed'] });
    },
  });

  function chooseFile(f: File | null) {
    setComposeError(null);
    if (!f) return setFile(null);
    if (!ACCEPT.split(',').includes(f.type)) return setComposeError('Use a JPEG, PNG, MP4 or WebM file');
    if (f.type.startsWith('video/') && f.size > VIDEO_MAX) return setComposeError('Videos can be up to 20 MB');
    if (f.type.startsWith('image/') && f.size > PHOTO_MAX) return setComposeError('Photos can be up to 5 MB');
    setFile(f);
  }

  function onShare(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() && !file) return setComposeError('Write something, or add a photo or video');
    setComposeError(null);
    share.mutate();
  }

  return (
    <>
      <PageHeader title="VirtuMedia" subtitle="Share photos, videos and quotes with your colleagues." />

      <Card className="mb-6">
        <form onSubmit={onShare} className="space-y-3">
          <textarea
            className="input min-h-24"
            maxLength={1000}
            placeholder={asQuote ? 'Type the quote…' : 'What is on your mind?'}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />

          {preview && file && (
            <div className="relative inline-block">
              {file.type.startsWith('video/')
                ? <video src={preview} controls className="max-h-64 rounded-lg" />
                : <img src={preview} alt="Selected" className="max-h-64 rounded-lg" />}
              <button type="button" onClick={() => setFile(null)} className="absolute right-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-xs font-medium text-slate-700 hover:text-red-600">
                Remove
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <label className="flex items-center gap-2 text-slate-700">
                <input type="checkbox" className="accent-brand-600" checked={asQuote} onChange={(e) => setAsQuote(e.target.checked)} />
                Share as a quote
              </label>
              <label className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50">
                {file ? 'Change photo or video' : 'Add photo or video'}
                <input type="file" accept={ACCEPT} className="sr-only" onChange={(e) => chooseFile(e.target.files?.[0] ?? null)} />
              </label>
              <span className="text-xs text-slate-500">Photos up to 5 MB, videos up to 20 MB</span>
            </div>
            <Button type="submit" loading={share.isPending}>Share</Button>
          </div>

          <ErrorMessage error={composeError ?? (share.error ? errorMessage(share.error) : null)} />
        </form>
      </Card>

      {isLoading && <Loading />}
      <ErrorMessage error={error} />
      {!isLoading && !error && posts.length === 0 && <EmptyState title="Nothing shared yet. Be the first!" />}

      {posts.map((post) => <PostCard key={post.id} post={post} />)}
    </>
  );
}

function PostCard({ post }: { post: mediaApi.MediaPost }) {
  const qc = useQueryClient();
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState('');
  const refresh = () => qc.invalidateQueries({ queryKey: ['media', 'feed'] });

  const like = useMutation({ mutationFn: () => mediaApi.toggleLike(post.id), onSuccess: refresh });
  const remove = useMutation({ mutationFn: () => mediaApi.remove(post.id), onSuccess: refresh });
  const send = useMutation({
    mutationFn: () => mediaApi.addComment(post.id, comment.trim()),
    onSuccess: () => { setComment(''); void refresh(); },
  });
  const removeComment = useMutation({ mutationFn: (commentId: number) => mediaApi.removeComment(commentId), onSuccess: refresh });

  function onComment(e: FormEvent) {
    e.preventDefault();
    if (comment.trim()) send.mutate();
  }

  return (
    <Card className="mb-4">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-600 text-sm font-semibold text-white">
          {initials(post.author.name)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-medium text-slate-900">{post.author.name}</p>
          <p className="text-xs text-slate-500">
            {post.author.jobTitle ? `${post.author.jobTitle} · ` : ''}{fmtDateTime(post.createdAt)}
          </p>
        </div>
        {post.canDelete && (
          <button
            type="button"
            aria-label="Delete post"
            onClick={() => { if (window.confirm('Delete this post?')) remove.mutate(); }}
            className="text-slate-400 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>

      {post.kind === 'quote' ? (
        <blockquote className="mt-4 rounded-xl bg-gradient-to-br from-amber-50 to-rose-50 p-5 text-lg italic text-slate-800">
          <Quote className="mb-2 h-6 w-6 text-rose-400" />
          {post.body}
        </blockquote>
      ) : (
        post.body && <p className="mt-3 whitespace-pre-line text-slate-800">{post.body}</p>
      )}

      {post.hasMedia && <MediaView post={post} />}

      <div className="mt-4 flex items-center gap-5 border-t border-slate-100 pt-3 text-sm">
        <button
          type="button"
          onClick={() => like.mutate()}
          disabled={like.isPending}
          aria-pressed={post.likedByMe}
          className={clsx('flex items-center gap-1.5', post.likedByMe ? 'text-rose-600' : 'text-slate-600 hover:text-rose-600')}
        >
          <Heart className={clsx('h-4 w-4', post.likedByMe && 'fill-current')} />
          {post.likeCount}
        </button>
        <button type="button" onClick={() => setShowComments((v) => !v)} className="flex items-center gap-1.5 text-slate-600 hover:text-brand-700">
          <MessageCircle className="h-4 w-4" />
          {post.comments.length}
        </button>
      </div>

      {showComments && (
        <div className="mt-3 space-y-2">
          {post.comments.map((c) => (
            <div key={c.id} className="flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm">
              <p className="min-w-0 flex-1">
                <span className="font-medium text-slate-800">{c.author.name}</span>{' '}
                <span className="text-slate-700">{c.body}</span>
              </p>
              {c.canDelete && (
                <button
                  type="button"
                  aria-label="Delete comment"
                  onClick={() => { if (window.confirm('Delete this comment?')) removeComment.mutate(c.id); }}
                  className="text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          <form onSubmit={onComment} className="flex gap-2">
            <input className="input flex-1" maxLength={500} placeholder="Write a comment…" value={comment} onChange={(e) => setComment(e.target.value)} />
            <Button type="submit" variant="secondary" loading={send.isPending} disabled={!comment.trim()} aria-label="Send comment">
              <Send className="h-4 w-4" />
            </Button>
          </form>
          <ErrorMessage error={
            [send.error, removeComment.error, like.error, remove.error].find(Boolean)
              ? errorMessage([send.error, removeComment.error, like.error, remove.error].find(Boolean))
              : null
          } />
        </div>
      )}
    </Card>
  );
}

// Fetches the file with the access token, then shows it
function MediaView({ post }: { post: mediaApi.MediaPost }) {
  const { data: blob, error } = useQuery({
    queryKey: ['mediafile', post.id],
    queryFn: () => mediaApi.mediaFile(post.id),
    staleTime: Infinity,
  });
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!blob) return;
    const created = URL.createObjectURL(blob);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [blob]);

  if (error) return <p className="mt-3 text-sm text-red-600">{errorMessage(error)}</p>;
  if (!url) return <div className="mt-3 h-48 animate-pulse rounded-xl bg-slate-100" />;

  return post.kind === 'video'
    ? <video src={url} controls className="mt-3 max-h-96 w-full rounded-xl bg-black" />
    : <img src={url} alt={post.body || 'Shared photo'} className="mt-3 max-h-[28rem] w-full rounded-xl bg-slate-50 object-contain" />;
}
