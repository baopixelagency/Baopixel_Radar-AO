import { Agent, fetch as undiciFetch } from 'undici';

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';

/**
 * marchespublics.sn présente un certificat auto-signé : sans cet agent, toute
 * requête échoue. On garde la tolérance TLS cantonnée à cet agent-là plutôt que
 * de la basculer globalement via NODE_TLS_REJECT_UNAUTHORIZED.
 */
const insecureAgent = new Agent({ connect: { rejectUnauthorized: false } });

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
  ) {
    super(`HTTP ${status} sur ${url}`);
  }
}

type FetchOptions = {
  /** Accepter les certificats auto-signés (marchespublics.sn). */
  insecure?: boolean;
  /** Corps de formulaire à poster. */
  form?: Record<string, string>;
  /** Jeu de caractères de la réponse ; les vieux sites Joomla sont en latin-1. */
  charset?: 'utf-8' | 'latin1';
  timeoutMs?: number;
};

/**
 * Récupère une page en texte, avec timeout, User-Agent et décodage explicite.
 * Une erreur serveur ou réseau est retentée une fois : les portails visés sont
 * régulièrement instables quelques secondes.
 */
export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  try {
    return await fetchTextOnce(url, opts);
  } catch (error) {
    const retryable = !(error instanceof HttpError) || error.status >= 500;
    if (!retryable) throw error;

    await new Promise((resolve) => setTimeout(resolve, 1_500));
    return fetchTextOnce(url, opts);
  }
}

async function fetchTextOnce(url: string, opts: FetchOptions): Promise<string> {
  const { insecure = false, form, charset = 'utf-8', timeoutMs = 30_000 } = opts;

  const res = await undiciFetch(url, {
    method: form ? 'POST' : 'GET',
    headers: {
      'user-agent': UA,
      'accept-language': 'fr-FR,fr;q=0.9',
      ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
    signal: AbortSignal.timeout(timeoutMs),
    ...(insecure ? { dispatcher: insecureAgent } : {}),
  });

  if (!res.ok) throw new HttpError(res.status, url);

  const buffer = await res.arrayBuffer();
  return new TextDecoder(charset === 'latin1' ? 'windows-1252' : 'utf-8').decode(buffer);
}
