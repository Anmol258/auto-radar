import {
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  KeyRound,
  Play,
  Trash2,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';

const GH_TOKEN_KEY = 'auto-radar:gh-token:v1';

export function detectGithubRepo(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host.endsWith('.github.io')) {
      const owner = host.replace(/\.github\.io$/, '');
      const seg = window.location.pathname.split('/').filter(Boolean)[0];
      if (owner && seg) {
        return `${owner}/${seg}`;
      }
    }
  }
  return 'Anmol258/auto-radar';
}

export function getSavedGhToken(): string {
  try {
    return window.localStorage.getItem(GH_TOKEN_KEY)?.trim() ?? '';
  } catch {
    return '';
  }
}

export async function triggerGithubScrape(
  token: string,
  ownerRepo = detectGithubRepo()
): Promise<void> {
  const res = await fetch(
    `https://api.github.com/repos/${ownerRepo}/actions/workflows/scrape.yml/dispatches`,
    {
      method: 'POST',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token.trim()}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref: 'main' }),
    }
  );

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      throw new Error(
        'GitHub-Token ungültig oder fehlende „Actions: Read and write“-Berechtigung.'
      );
    }
    throw new Error(`GitHub API HTTP ${res.status}${text ? `: ${text.slice(0, 120)}` : ''}`);
  }
}

interface ScanModalProps {
  open: boolean;
  onClose: () => void;
  onScanStarted: () => void;
}

export function ScanModal({ open, onClose, onScanStarted }: ScanModalProps) {
  const [savedToken, setSavedToken] = useState<string>(() => getSavedGhToken());
  const [tokenInput, setTokenInput] = useState('');
  const [setupOpen, setSetupOpen] = useState(() => !getSavedGhToken());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFeedback, setSavedFeedback] = useState(false);

  if (!open) return null;

  const ownerRepo = detectGithubRepo();
  const actionsUrl = `https://github.com/${ownerRepo}/actions/workflows/scrape.yml`;

  async function handleStartScan() {
    if (!savedToken) return;
    setBusy(true);
    setError(null);
    try {
      await triggerGithubScrape(savedToken, ownerRepo);
      onScanStarted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  function handleSaveToken(e: FormEvent) {
    e.preventDefault();
    const cleaned = tokenInput.trim();
    if (!cleaned) return;
    try {
      window.localStorage.setItem(GH_TOKEN_KEY, cleaned);
      setSavedToken(cleaned);
      setTokenInput('');
      setError(null);
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2000);
    } catch {
      setError('Konnte Token nicht im Browser speichern.');
    }
  }

  function handleRemoveToken() {
    try {
      window.localStorage.removeItem(GH_TOKEN_KEY);
    } catch {
      // Ignore storage error
    }
    setSavedToken('');
    setSetupOpen(true);
    setError(null);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Live-Scan starten"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-xl dark:border dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Live-Scan auf GitHub starten
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-600 active:scale-95 dark:bg-slate-800 dark:text-slate-300"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Startet den Scraper direkt auf GitHub Actions. Nach ca. 45–60 Sekunden lädt die
          App die neuen Autos automatisch nach.
        </p>

        {error && (
          <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {savedToken && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartScan()}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-blue-600 px-4 text-sm font-bold text-white shadow-sm active:scale-[0.99] disabled:opacity-60"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{busy ? 'Wird gestartet…' : 'Live-Scan jetzt starten'}</span>
            </button>
          )}

          <a
            href={actionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-xs font-semibold text-slate-700 active:scale-[0.99] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <span>GitHub Actions öffnen</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Collapsible Fine-Grained Token Setup */}
        <div className="mt-4 border-t border-slate-100 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setSetupOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-700 dark:text-slate-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
              <span>
                1-Tap Scan per Token {savedToken ? '(gespeichert)' : '(optional)'}
              </span>
            </span>
            {setupOpen ? (
              <ChevronUp className="h-4 w-4 text-slate-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-slate-400" />
            )}
          </button>

          {setupOpen && (
            <div className="mt-3 space-y-3 text-xs text-slate-600 dark:text-slate-400">
              <ol className="list-decimal space-y-1 pl-4 text-[11px] leading-relaxed">
                <li>
                  Auf GitHub: <strong>Settings → Developer settings → Personal access tokens → Fine-grained tokens</strong>.
                </li>
                <li>
                  Nur Repo <code>{ownerRepo}</code> auswählen → unter <strong>Repository permissions</strong> bei <strong>Actions</strong> auf <strong>Read and write</strong> stellen.
                </li>
                <li>Token generieren und hier einfügen (bleibt nur lokal auf deinem iPhone).</li>
              </ol>

              <form onSubmit={handleSaveToken} className="flex gap-2">
                <input
                  type="password"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder={savedToken ? 'Neuen Token eingeben…' : 'github_pat_…'}
                  className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
                />
                <button
                  type="submit"
                  className="inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-slate-900 px-3.5 text-xs font-semibold text-white active:scale-95 dark:bg-blue-600"
                >
                  {savedFeedback ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Gespeichert</span>
                    </>
                  ) : (
                    <span>Speichern</span>
                  )}
                </button>
              </form>

              {savedToken && (
                <button
                  type="button"
                  onClick={handleRemoveToken}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Gespeicherten Token entfernen</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
