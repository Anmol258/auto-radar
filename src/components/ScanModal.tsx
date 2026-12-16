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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Live-Scan starten"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-2xl border-t border-zinc-200/80 bg-white p-5 pb-safe shadow-2xl sm:rounded-2xl sm:border dark:border-zinc-800 dark:bg-[#141417]">
        <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-zinc-300 sm:hidden dark:bg-zinc-700" />
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
            Live-Scan auf GitHub
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Schließen"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1.5 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
          Startet den Scraper direkt auf GitHub Actions. Nach ca. 45–60 Sekunden lädt die
          App die neuen Autos automatisch nach.
        </p>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="mt-4 space-y-2">
          {savedToken && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleStartScan()}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white active:scale-[0.99] disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{busy ? 'Wird gestartet…' : 'Live-Scan jetzt starten'}</span>
            </button>
          )}

          <a
            href={actionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-4 text-xs font-medium text-zinc-700 active:scale-[0.99] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <span>GitHub Actions öffnen</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Collapsible Fine-Grained Token Setup */}
        <div className="mt-4 border-t border-zinc-200/70 pt-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setSetupOpen((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-medium text-zinc-700 dark:text-zinc-300"
          >
            <span className="inline-flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5 text-zinc-400" />
              <span>
                1-Tap Scan per Token {savedToken ? '(gespeichert)' : '(optional)'}
              </span>
            </span>
            {setupOpen ? (
              <ChevronUp className="h-4 w-4 text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 text-zinc-400" />
            )}
          </button>

          {setupOpen && (
            <div className="mt-3 space-y-3 text-xs text-zinc-500 dark:text-zinc-400">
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
                  className="h-9 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-xs text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                />
                <button
                  type="submit"
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-zinc-900 px-3 text-xs font-medium text-white active:scale-95 dark:bg-zinc-100 dark:text-zinc-950"
                >
                  {savedFeedback ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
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
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-600 dark:text-rose-400"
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
