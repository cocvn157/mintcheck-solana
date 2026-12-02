import { useState } from "react";
import { AlertTriangle, Check, Copy, ExternalLink, KeyRound, Wallet, X } from "lucide-react";
import type { ApiKeyConfig, SafetyVerdictResult } from "../types/mintcheck";
import { fetchWalletSolBalance } from "../services/solanaRpc";

interface ApiKeyModalProps {
  open: boolean;
  current: ApiKeyConfig | null;
  onClose: () => void;
  onSave: (config: ApiKeyConfig | null) => void;
}

export function ApiKeyModal({ open, current, onClose, onSave }: ApiKeyModalProps) {
  const [key, setKey] = useState(current?.key ?? "");
  const [tier, setTier] = useState<"demo" | "pro">(current?.tier ?? "demo");

  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="CoinGecko API key settings">
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <KeyRound size={16} strokeWidth={1.6} />
            Optional CoinGecko API key
          </h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>
          MintCheck runs out of the box on public CoinGecko and GeckoTerminal endpoints. If you have
          a Demo or Pro key, enter it below for higher rate limits on simple price lookups. The key
          stays strictly in browser memory for this tab session and is never written to storage.
        </p>

        <div className="modal-field">
          <label className="modal-label" htmlFor="cg-tier-select">
            Key tier
          </label>
          <select
            id="cg-tier-select"
            className="modal-input"
            value={tier}
            onChange={(e) => setTier(e.target.value === "pro" ? "pro" : "demo")}
          >
            <option value="demo">Demo (x-cg-demo-api-key)</option>
            <option value="pro">Analyst / Pro (x-cg-pro-api-key)</option>
          </select>
        </div>

        <div className="modal-field">
          <label className="modal-label" htmlFor="cg-key-input">
            API key (in-memory only)
          </label>
          <input
            id="cg-key-input"
            type="password"
            className="modal-input mono"
            placeholder="CG-..."
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </div>

        <div className="modal-footer">
          {current && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setKey("");
                onSave(null);
                onClose();
              }}
            >
              Clear key
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              const trimmed = key.trim();
              onSave(trimmed ? { key: trimmed, tier } : null);
              onClose();
            }}
          >
            Apply to session
          </button>
        </div>
      </div>
    </div>
  );
}

interface WalletModalProps {
  open: boolean;
  walletAddress: string | null;
  walletSolBalance: number | null;
  onClose: () => void;
  onConnectResult: (address: string, solBalance: number) => void;
  onDisconnect: () => void;
}

interface InjectedSolanaProvider {
  isPhantom?: boolean;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString(): string } }>;
  disconnect?: () => Promise<void>;
}

export function WalletModal({
  open,
  walletAddress,
  walletSolBalance,
  onClose,
  onConnectResult,
  onDisconnect,
}: WalletModalProps) {
  const [manualAddress, setManualAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const connectBrowserWallet = async (kind: "phantom" | "solflare") => {
    setError(null);
    const win = window as unknown as {
      solana?: InjectedSolanaProvider;
      solflare?: InjectedSolanaProvider;
    };
    const provider = kind === "phantom" ? win.solana : win.solflare;
    if (!provider || typeof provider.connect !== "function") {
      setError(`${kind === "phantom" ? "Phantom" : "Solflare"} browser extension not detected. Paste any wallet address below for read-only SOL balance preview`);
      return;
    }

    setLoading(true);
    try {
      const resp = await provider.connect();
      const pubkey = resp.publicKey.toString();
      const bal = await fetchWalletSolBalance(pubkey);
      onConnectResult(pubkey, bal.sol);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection cancelled");
    } finally {
      setLoading(false);
    }
  };

  const previewPastedWallet = async () => {
    const trimmed = manualAddress.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(trimmed)) {
      setError("Enter a valid Solana wallet public key (32–44 base58 characters)");
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const bal = await fetchWalletSolBalance(trimmed);
      onConnectResult(trimmed, bal.sol);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch SOL balance from RPC");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Read-only wallet connection">
      <div className="modal-card">
        <div className="modal-header">
          <h2 className="modal-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Wallet size={16} strokeWidth={1.6} />
            Read-only wallet preview
          </h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>
          MintCheck never requests transaction signatures or approvals. Connect Phantom/Solflare or
          paste a public address to preview your SOL balance alongside swap slippage estimates.
        </p>

        {walletAddress && (
          <div
            style={{
              padding: 12,
              borderRadius: "var(--radius-control)",
              background: "var(--clear-tint)",
              border: "1px solid var(--clear-border)",
              fontSize: 13,
            }}
          >
            <div className="mono" style={{ fontWeight: 500, wordBreak: "break-all" }}>
              {walletAddress}
            </div>
            <div style={{ marginTop: 4, color: "var(--clear-ink)" }}>
              SOL balance:{" "}
              <span className="mono">
                {walletSolBalance !== null ? `${walletSolBalance.toFixed(4)} SOL` : "—"}
              </span>
            </div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, justifyContent: "center" }}
            disabled={loading}
            onClick={() => void connectBrowserWallet("phantom")}
          >
            Connect Phantom
          </button>
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, justifyContent: "center" }}
            disabled={loading}
            onClick={() => void connectBrowserWallet("solflare")}
          >
            Connect Solflare
          </button>
        </div>

        <div className="modal-field">
          <label className="modal-label" htmlFor="readonly-wallet-input">
            Or paste public key (read-only)
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              id="readonly-wallet-input"
              className="modal-input mono"
              placeholder="Paste Solana public key"
              value={manualAddress}
              onChange={(e) => setManualAddress(e.target.value)}
            />
            <button
              type="button"
              className="btn-primary"
              disabled={loading}
              onClick={() => void previewPastedWallet()}
            >
              Load
            </button>
          </div>
        </div>

        {error && <div className="input-error">{error}</div>}

        <div className="modal-footer">
          {walletAddress && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                onDisconnect();
                onClose();
              }}
            >
              Disconnect
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

interface BlinkDrawerModalProps {
  open: boolean;
  mint: string;
  symbol: string;
  onClose: () => void;
}

export function BlinkDrawerModal({ open, mint, symbol, onClose }: BlinkDrawerModalProps) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;

  const origin = typeof window !== "undefined" ? window.location.origin : "https://mintcheck.app";
  const actionApiUrl = `${origin}/api/actions/inspect?mint=${encodeURIComponent(mint)}`;
  const blinkUri = `solana-action:${actionApiUrl}`;

  const actionsJsonPreview = JSON.stringify(
    {
      rules: [
        { pathPattern: "/inspect/*", apiPath: "/api/actions/inspect?mint=*" },
        { pathPattern: "/", apiPath: "/api/actions/inspect" },
      ],
    },
    null,
    2,
  );

  const actionPayloadPreview = JSON.stringify(
    {
      type: "action",
      title: `MintCheck — ${symbol} Safety Receipt`,
      description: `Inspect Mint Authority, Freeze Authority, Token-2022 extensions, and CoinGecko DEX liquidity for ${mint}`,
      label: "Open Safety Receipt",
      links: {
        actions: [{ label: "Inspect Mint", href: `${origin}/?mint=${mint}` }],
      },
    },
    null,
    2,
  );

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Solana Blink preview">
      <div className="modal-card" style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2 className="modal-title">Solana Actions / Blink preview</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>
          Shareable Solana Action URI mapped via <span className="mono">/actions.json</span> to{" "}
          <span className="mono">/api/actions/inspect</span>.
        </p>

        <div className="modal-field">
          <span className="modal-label">solana-action URI</span>
          <pre className="modal-code-box">{blinkUri}</pre>
        </div>

        <div className="modal-field">
          <span className="modal-label">public/actions.json rule</span>
          <pre className="modal-code-box">{actionsJsonPreview}</pre>
        </div>

        <div className="modal-field">
          <span className="modal-label">GET /api/actions/inspect response</span>
          <pre className="modal-code-box">{actionPayloadPreview}</pre>
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => {
              void navigator.clipboard.writeText(blinkUri);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? <Check size={16} strokeWidth={1.6} /> : <Copy size={16} strokeWidth={1.6} />}
            {copied ? "Copied URI" : "Copy Blink URI"}
          </button>
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

interface JupiterWarningModalProps {
  open: boolean;
  symbol: string;
  mint: string;
  verdict: SafetyVerdictResult;
  onClose: () => void;
  onConfirmOpen: () => void;
}

export function JupiterWarningModal({
  open,
  symbol,
  mint,
  verdict,
  onClose,
  onConfirmOpen,
}: JupiterWarningModalProps) {
  if (!open) return null;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Swap risk confirmation">
      <div className="modal-card">
        <div className="modal-header">
          <h2
            className="modal-title"
            style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--risk-ink)" }}
          >
            <AlertTriangle size={18} strokeWidth={1.6} />
            Confirm swap risk for {symbol}
          </h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={16} strokeWidth={1.6} />
          </button>
        </div>

        <p style={{ margin: 0, fontSize: 13, color: "var(--ink-secondary)" }}>
          {verdict.attribution} marked <strong style={{ fontWeight: 600 }}>{symbol}</strong> as{" "}
          <strong style={{ fontWeight: 600 }}>{verdict.verdict}</strong> ({verdict.score}/100).
          Review the flagged items below before continuing to Jupiter:
        </p>

        {verdict.dangerousFlags.length > 0 ? (
          <ul className="flag-list">
            {verdict.dangerousFlags.map((flag) => (
              <li key={flag}>{flag}</li>
            ))}
          </ul>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: "var(--caution-ink)" }}>
            {verdict.headline}
          </p>
        )}

        <div className="mono" style={{ fontSize: 12, color: "var(--ink-muted)", wordBreak: "break-all" }}>
          Mint: {mint}
        </div>

        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Stay on receipt
          </button>
          <button type="button" className="btn-primary" onClick={onConfirmOpen}>
            <ExternalLink size={16} strokeWidth={1.6} />
            Continue to Jupiter
          </button>
        </div>
      </div>
    </div>
  );
}
