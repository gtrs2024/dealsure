import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Loader2 } from 'lucide-react';
import { contractFingerprint } from '../../shared/contract';
import { formatDate } from '../../shared/campaignRules';
import type { Campaign } from '../../shared/types';
import { useAction } from '../lib/useAction';
import { Button } from './Button';
import { Card, CardTitle } from './Card';
import { Contract } from './Contract';

/** Writes any text as a CSS string, so a name can't break the page style. */
const cssString = (text: string) => `"${Array.from(text, (letter) => `\\${letter.codePointAt(0)!.toString(16)} `).join('')}"`;

/** What is printed at the top and bottom of every page. */
function pageStyle({ id, signatures }: Campaign) {
  const names = `${signatures?.brand?.details.legalName} and ${signatures?.creator?.details.legalName}`;
  const font = "font: 9pt 'Anek Latin Variable', sans-serif; color: #000;";
  const header = `${font} vertical-align: bottom; padding-bottom: 2mm; margin-bottom: 6mm; border-bottom: 0.3mm solid #000;`;
  return `@page {
    size: A4; margin: 24mm 21mm 25mm;
    @top-left { content: "Brand Collaboration Agreement"; ${header} }
    @top-right { content: ${cssString(names)}; ${header} }
    @bottom-left { content: ${cssString(`Agreement no. ${id}, page `)} counter(page) " of " counter(pages); ${font} }
    @bottom-right { content: "Brand\\2019 s initials ____________    Creator\\2019 s initials ____________"; ${font} white-space: pre; }
  }
  @page :first { margin-top: 17mm; @top-left { content: none; border: 0; } @top-right { content: none; border: 0; } }`;
}

/** Lets anyone on the deal save or print the signed contract, also after the deal has ended. */
export function ContractCard({ campaign }: { campaign: Campaign }) {
  const { isBusy, error, run } = useAction();
  const [isPrepared, setIsPrepared] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const { agreement, contract } = campaign;

  useEffect(() => {
    if (!isPrepared) return;
    // The document's title becomes the suggested file name.
    const title = document.title;
    const restore = () => {
      document.title = title;
      setIsPrepared(false);
    };
    window.addEventListener('afterprint', restore, { once: true });
    let isStale = false;
    // Measuring lays the contract out, which makes the browser fetch its fonts before we wait for them.
    paper.current?.getBoundingClientRect();
    document.fonts.ready.then(() => {
      if (isStale) return;
      document.title = `DealSure contract ${campaign.id}`;
      window.print();
    });
    return () => {
      isStale = true;
      document.title = title;
      window.removeEventListener('afterprint', restore);
    };
  }, [isPrepared, campaign.id]);

  if (!agreement || !contract) return null;

  const handleDownload = () => run(async () => {
    if (await contractFingerprint(campaign) !== agreement.fingerprint) {
      throw new Error('This contract no longer matches the fingerprint taken when it was signed, so it may have been changed. Contact DealSure before you rely on it.');
    }
    setIsPrepared(true);
  });

  return (
    <Card className="space-y-3">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="text-xl">Signed contract</CardTitle>
          <p className="mt-1 text-quiet">
            Signed by both sides on {formatDate([agreement.brandSignedAt, agreement.creatorSignedAt].sort()[1])}. In the window that opens, choose Save as PDF, or print it.
          </p>
        </div>
        <Button size="sm" className="shrink-0" onClick={handleDownload} disabled={isBusy || isPrepared}>
          {isBusy || isPrepared ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          Download Contract
        </Button>
      </div>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {isPrepared && createPortal(
        <div ref={paper} className="contract-paper" inert>
          <style>{pageStyle(campaign)}</style>
          <Contract campaign={campaign} />
        </div>,
        document.body,
      )}
    </Card>
  );
}
