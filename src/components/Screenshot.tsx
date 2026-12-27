import { useEffect, useState, type DragEvent } from 'react';
import { ImageUp } from 'lucide-react';
import { api } from '../api/client';
import { cleanImage } from '../lib/cleanImage';
import { useAction } from '../lib/useAction';
import { cn } from '../lib/utils';
import { Button } from './Button';
import { Modal } from './Modal';

interface ScreenshotProps {
  campaignId: string;
  screenshotId?: string;
  /** Older work has a web address instead of an upload. */
  screenshotUrl?: string;
}

/** A small view of a screenshot. Pressing it opens the full picture. */
export function Screenshot({ campaignId, screenshotId, screenshotUrl }: ScreenshotProps) {
  const [loaded, setLoaded] = useState<{ id: string; image: string }>();
  const [isOpen, setIsOpen] = useState(false);
  const { error, run } = useAction();

  useEffect(() => {
    let isCurrent = true;
    if (screenshotId) {
      run(async () => {
        const { image } = await api.getImage(campaignId, screenshotId);
        if (isCurrent) setLoaded({ id: screenshotId, image });
      });
    }
    return () => {
      isCurrent = false;
    };
  }, [campaignId, screenshotId]);

  const image = screenshotId ? (loaded?.id === screenshotId ? loaded.image : undefined) : screenshotUrl;
  if (error) return <p className="text-red-700">{error}</p>;
  if (!image) return <div className="h-20 w-20 rounded-xl bg-paper" />;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="h-20 w-20 shrink-0 cursor-pointer overflow-hidden rounded-xl border border-gray-300 transition-colors hover:border-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
      >
        <img src={image} alt="View the screenshot" referrerPolicy="no-referrer" className="h-full w-full object-cover object-top" />
      </button>
      {isOpen && (
        <Modal label="Screenshot" onClose={() => setIsOpen(false)} className="max-w-4xl p-5">
          <img src={image} alt="Screenshot of the submitted post" referrerPolicy="no-referrer" className="mx-auto max-h-[72vh] rounded-xl object-contain" />
          <Button variant="outline" className="mx-auto mt-4 flex" onClick={() => setIsOpen(false)}>Close</Button>
        </Modal>
      )}
    </>
  );
}

interface ScreenshotFieldProps {
  campaignId: string;
  /** Says which work it belongs to, for people who can't see the page. */
  title: string;
  screenshotId?: string;
  onChange: (screenshotId: string) => void;
}

/** Where a creator chooses or drops an image. It is checked and redrawn before it is saved. */
export function ScreenshotField({ campaignId, title, screenshotId, onChange }: ScreenshotFieldProps) {
  const { isBusy, error, run } = useAction();
  const [isOver, setIsOver] = useState(false);

  const add = (file?: File) => {
    if (!file || isBusy) return;
    run(async () => onChange((await api.uploadImage(campaignId, await cleanImage(file))).id));
  };

  const drop = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setIsOver(true);
    },
    onDragLeave: () => setIsOver(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setIsOver(false);
      add(e.dataTransfer.files[0]);
    },
  };

  return (
    <div>
      <p className="mb-1 font-medium text-gray-700">Screenshot of the post</p>
      <div className="flex items-center gap-4">
        {screenshotId && <Screenshot campaignId={campaignId} screenshotId={screenshotId} />}
        <label
          {...drop}
          className={cn(
            'flex min-h-20 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-gray-400 px-4 py-3 transition-colors hover:border-black has-focus-visible:border-black has-focus-visible:ring-1 has-focus-visible:ring-black',
            isOver && 'border-black bg-paper',
          )}
        >
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            aria-label={`Screenshot of ${title}`}
            className="sr-only"
            disabled={isBusy}
            onChange={(e) => {
              add(e.target.files?.[0]);
              // Lets the same file be chosen again after an error.
              e.target.value = '';
            }}
          />
          <ImageUp className="h-6 w-6 shrink-0" />
          <span className="leading-snug">
            <span className="block font-semibold text-black">{isBusy ? 'Checking the image...' : screenshotId ? 'Replace the image' : 'Upload an image'}</span>
            <span className="block text-sm text-quiet">PNG, JPG or WebP, up to 10 MB</span>
          </span>
        </label>
      </div>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </div>
  );
}
