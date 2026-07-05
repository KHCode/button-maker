import { Download, X } from "lucide-react";

export default function DownloadBanner({ pdfReady, onDismiss }) {
  if (!pdfReady) return null;
  return (
    <div className="bm-download-banner no-print">
      <Download size={15} />
      <span>Your PDF is ready.</span>
      <a
        href={pdfReady.url}
        download={pdfReady.filename}
        className="bm-download-link"
        onClick={() => setTimeout(onDismiss, 300)}
      >
        Download {pdfReady.filename}
      </a>
      <div className="bm-spacer" />
      <button className="bm-btn" onClick={onDismiss}>
        <X size={14} />
      </button>
    </div>
  );
}
