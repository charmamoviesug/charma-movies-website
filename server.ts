import { spawn } from 'child_process';
import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  getCatalog,
  getMovieDetails,
  getSeasonEpisodes,
  getShareMetadata,
  resolvePlayableStream,
  resolveYoCinemaImageById,
  searchCatalog,
  validateStreamUrl,
  validateSubtitleUrl,
} from './server/movieService.ts';
import {
  getSportsEvent,
  getSportsFeed,
  getSportsLeagues,
} from './server/sportsService.ts';
import type { MediaType, MediaTypeFilter } from './src/types/movie.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndexPath));

function sanitizeDownloadFilename(rawName: string | undefined, urlPathname: string): string {
  const extMatch = urlPathname.match(/\.(mp4|mkv|webm|m4v)$/i);
  const ext = extMatch ? extMatch[0].toLowerCase() : '.mp4';
  const stripped = (rawName || path.basename(urlPathname, path.extname(urlPathname)) || 'Charma_Movies_Video')
    .replace(/\.(mp4|mkv|webm|m4v)$/i, '');
  const base = stripped
    .replace(/[^a-zA-Z0-9._ -]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 80);
  return `${base || 'Charma_Movies_Video'}${ext}`;
}

function srtToWebVtt(srt: string): string {
  return (
    'WEBVTT\n\n' +
    srt
      .replace(/\r+/g, '')
      .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
  );
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

async function injectShareMetaTags(html: string, req: express.Request): Promise<string> {
  const titleId = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  if (!titleId) return html;
  const typeParam: MediaType = req.query.type === 'series' ? 'series' : 'movie';

  const meta = await getShareMetadata(titleId, typeParam).catch(() => null);
  if (!meta) return html;

  const safeTitle = escapeHtmlAttr(meta.title);
  const safeDesc = escapeHtmlAttr(meta.description);
  const imageTag = meta.bannerUrl
    ? `\n    <meta property="og:image" content="${escapeHtmlAttr(meta.bannerUrl)}" />\n    <meta name="twitter:image" content="${escapeHtmlAttr(meta.bannerUrl)}" />`
    : '';

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${safeDesc}" />${imageTag}`
    );
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, HEAD');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Range');
    res.setHeader(
      'Access-Control-Expose-Headers',
      'Content-Length, Content-Range, Accept-Ranges, Content-Disposition, Content-Type'
    );
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'charma-movies' });
  });

  app.post('/api/report-issue', (req, res) => {
    const body = req.body as Record<string, unknown> | undefined;
    const movieId = typeof body?.movieId === 'string' ? body.movieId.trim().slice(0, 120) : '';
    const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 180) : '';
    const category = typeof body?.category === 'string' ? body.category.trim().slice(0, 80) : '';
    const details = typeof body?.details === 'string' ? body.details.trim().slice(0, 800) : '';

    if (!movieId || !title || !category) {
      res.status(400).json({ error: 'Missing required issue report fields.' });
      return;
    }

    const reportId = `CHR-${Date.now().toString(36).toUpperCase()}`;
    console.info('[Charma Movies Issue Report]', { reportId, movieId, title, category, details });
    res.status(201).json({ ok: true, reportId });
  });

  app.get('/api/tmdb/catalog', async (req, res) => {
    try {
      const force = req.query.refresh === '1';
      const catalog = await getCatalog(force);
      res.json(catalog);
    } catch (error) {
      console.error('Catalog propagation error:', error);
      res.status(502).json({ error: 'Unable to fetch movie catalog.' });
    }
  });

  app.get('/api/tmdb/details', async (req, res) => {
    try {
      const id = typeof req.query.id === 'string' ? req.query.id : '';
      const title = typeof req.query.title === 'string' ? req.query.title : '';
      const type: MediaType = req.query.type === 'series' ? 'series' : 'movie';

      if (!id && !title) {
        res.status(400).json({ error: 'Missing movie id or title.' });
        return;
      }

      const details = await getMovieDetails({
        id,
        title,
        type,
        tmdbId: typeof req.query.tmdbId === 'string' ? req.query.tmdbId : undefined,
        munoId: typeof req.query.munoId === 'string' ? req.query.munoId : undefined,
        seriesCode: typeof req.query.seriesCode === 'string' ? req.query.seriesCode : undefined,
        videoUrl: typeof req.query.videoUrl === 'string' ? req.query.videoUrl : undefined,
        vjName: typeof req.query.vjName === 'string' ? req.query.vjName : undefined,
        detailPath: typeof req.query.detailPath === 'string' ? req.query.detailPath : undefined,
      });

      res.json(details);
    } catch (error) {
      console.error('Details fetch error:', error);
      res.status(502).json({ error: 'Unable to load film details.' });
    }
  });

  app.get('/api/tmdb/season', async (req, res) => {
    try {
      const tmdbId = typeof req.query.tmdbId === 'string' ? req.query.tmdbId : '';
      const detailPath = typeof req.query.detailPath === 'string' ? req.query.detailPath : '';
      const season = typeof req.query.season === 'string' ? req.query.season : '1';
      if (!tmdbId && !detailPath) {
        res.status(400).json({ error: 'Missing identifier for season lookup.' });
        return;
      }

      const payload = await getSeasonEpisodes({
        tmdbId,
        season,
        backdrop: typeof req.query.backdrop === 'string' ? req.query.backdrop : undefined,
        seriesCode: typeof req.query.seriesCode === 'string' ? req.query.seriesCode : undefined,
        detailPath: detailPath || undefined,
      });
      res.json(payload);
    } catch (error) {
      console.error('Season fetch error:', error);
      res.status(502).json({ error: 'Unable to load season episodes.' });
    }
  });

  app.get('/api/tmdb/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const rawType = typeof req.query.type === 'string' ? req.query.type : 'all';
      const type: MediaTypeFilter =
        rawType === 'movie' || rawType === 'series' ? rawType : 'all';

      const payload = await searchCatalog({ query: q, type });
      res.json(payload);
    } catch (error) {
      console.error('Search error:', error);
      res.status(502).json({ error: 'Search request failed.' });
    }
  });

  app.get('/api/stream/resolve', async (req, res) => {
    try {
      const id = typeof req.query.id === 'string' ? req.query.id : '';
      const detailPath =
        typeof req.query.detailPath === 'string' ? req.query.detailPath : undefined;
      if (!id && !detailPath) {
        res.status(400).json({ error: 'Missing media identifier.' });
        return;
      }
      const type: MediaType = req.query.type === 'series' ? 'series' : 'movie';
      const season = req.query.season ? Number(req.query.season) : undefined;
      const episode = req.query.episode ? Number(req.query.episode) : undefined;

      const resolved = await resolvePlayableStream({
        id,
        type,
        season: Number.isFinite(season) ? season : undefined,
        episode: Number.isFinite(episode) ? episode : undefined,
        detailPath,
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json(resolved);
    } catch (error) {
      console.error('Stream resolve error:', error);
      res.status(502).json({ error: 'Unable to resolve stream link.' });
    }
  });

  app.get('/api/captions/vtt', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const validatedUrl = validateSubtitleUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: 'Invalid subtitle URL.' });
      return;
    }

    try {
      const upstream = await fetch(validatedUrl.toString(), { redirect: 'error' });
      if (!upstream.ok) {
        res.status(upstream.status).end();
        return;
      }
      const text = await upstream.text();
      const vtt = text.trimStart().startsWith('WEBVTT') ? text : srtToWebVtt(text);
      res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.send(vtt);
    } catch (error) {
      console.error('Caption fetch error:', error);
      res.status(502).end();
    }
  });

  app.get('/api/yc-image', async (req, res) => {
    const id = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const kind = req.query.kind === 'hero' ? 'hero' : 'cover';
    if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) {
      res.status(400).end();
      return;
    }

    try {
      const targetUrl = await resolveYoCinemaImageById(id, kind);
      if (!targetUrl) {
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.redirect(302, targetUrl);
    } catch {
      res.status(502).end();
    }
  });

  // Sports endpoints (Axis Sports API)
  app.get('/api/sports/leagues', async (_req, res) => {
    try {
      const items = await getSportsLeagues();
      res.json({ items });
    } catch (error) {
      console.error('Sports leagues error:', error);
      res.status(502).json({ error: 'Unable to load sports leagues.' });
    }
  });

  app.get('/api/sports/feed', async (req, res) => {
    try {
      const leagueId =
        typeof req.query.leagueId === 'string' ? req.query.leagueId : undefined;
      const feed = await getSportsFeed(leagueId);
      res.setHeader('Cache-Control', 'no-store');
      res.json(feed);
    } catch (error) {
      console.error('Sports feed error:', error);
      res.status(502).json({ error: 'Unable to load live sports and fixtures.' });
    }
  });

  app.get('/api/sports/events/:id', async (req, res) => {
    try {
      const bypass = req.query.fresh === '1';
      const item = await getSportsEvent(req.params.id, bypass);
      res.setHeader('Cache-Control', 'no-store');
      res.json({ item });
    } catch (error) {
      console.error('Sports event error:', error);
      res.status(502).json({ error: 'Unable to load match stream.' });
    }
  });

  app.get('/api/stream', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const validatedUrl = validateStreamUrl(rawUrl);
    if (!validatedUrl) {
      res.status(400).json({ error: 'Invalid or disallowed stream URL.' });
      return;
    }

    const isDownload = req.query.download === '1';
    const isMkv = validatedUrl.pathname.toLowerCase().endsWith('.mkv');
    const shouldRemux =
      !isDownload && (req.query.remux === '1' || (isMkv && req.query.remux !== '0'));
    const requestedFilename = typeof req.query.filename === 'string' ? req.query.filename : undefined;

    if (shouldRemux) {
      const ffmpegArgs = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-user_agent',
        'Charma-Movies-Player/1.0',
        '-i',
        validatedUrl.toString(),
        '-c:v',
        'copy',
        '-c:a',
        'aac',
        '-b:a',
        '128k',
        '-movflags',
        'frag_keyframe+empty_moov+default_base_moof',
        '-f',
        'mp4',
        'pipe:1',
      ];

      let headersWritten = false;
      const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

      const cleanupFfmpeg = () => {
        if (!ffmpeg.killed) {
          ffmpeg.kill('SIGKILL');
        }
      };

      res.on('close', cleanupFfmpeg);

      ffmpeg.stdout.once('data', (firstChunk: Buffer) => {
        if (res.writableEnded) {
          cleanupFfmpeg();
          return;
        }
        headersWritten = true;
        res.status(200);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Accept-Ranges', 'none');
        res.write(firstChunk);
        ffmpeg.stdout.pipe(res);
      });

      ffmpeg.stderr.on('data', (errChunk: Buffer) => {
        console.warn('ffmpeg remux stderr:', errChunk.toString().trim());
      });

      ffmpeg.on('error', (err) => {
        console.error('ffmpeg spawn error:', err);
        if (!headersWritten && !res.headersSent) {
          res.status(502).json({ error: 'Unable to remux media stream.' });
        } else if (!res.writableEnded) {
          res.end();
        }
      });

      ffmpeg.on('close', (code) => {
        if (!headersWritten && !res.headersSent) {
          res.status(502).json({ error: `Remux stream exited with code ${code ?? 'unknown'}.` });
        } else if (!res.writableEnded) {
          res.end();
        }
      });

      return;
    }

    const abortController = new AbortController();

    res.on('close', () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    });

    try {
      const forwardHeaders: Record<string, string> = {
        'User-Agent': 'Charma-Movies-Player/1.0',
      };
      if (typeof req.headers.range === 'string') {
        forwardHeaders.Range = req.headers.range;
      }

      const upstream = await fetch(validatedUrl.toString(), {
        headers: forwardHeaders,
        redirect: 'error',
        signal: abortController.signal,
      });

      if (!upstream.ok && upstream.status !== 206) {
        res.status(upstream.status).json({ error: 'Media stream unavailable.' });
        return;
      }

      const upstreamContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      if (upstreamContentType.includes('text/html') || upstreamContentType.includes('application/json')) {
        res.status(502).json({ error: 'Upstream returned non-media content.' });
        return;
      }

      res.status(upstream.status);
      const fallbackContentType = isMkv ? 'video/x-matroska' : 'video/mp4';

      res.setHeader(
        'Content-Type',
        upstreamContentType && upstreamContentType !== 'application/octet-stream'
          ? upstreamContentType
          : fallbackContentType
      );
      res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');

      const passthroughHeaders = ['content-length', 'content-range', 'cache-control'];
      for (const headerName of passthroughHeaders) {
        const val = upstream.headers.get(headerName);
        if (val) res.setHeader(headerName, val);
      }

      if (isDownload) {
        const safeName = sanitizeDownloadFilename(requestedFilename, validatedUrl.pathname);
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      }

      if (upstream.body) {
        const nodeStream = Readable.fromWeb(
          upstream.body as unknown as import('stream/web').ReadableStream
        );
        nodeStream.on('error', () => {
          if (!res.headersSent) res.status(502).end();
          else res.end();
        });
        nodeStream.pipe(res);
      } else {
        res.end();
      }
    } catch (error) {
      if ((error as Error).name === 'AbortError') return;
      console.error('Stream proxy error:', error);
      if (!res.headersSent) {
        res.status(502).json({ error: 'Unable to proxy video stream.' });
      }
    }
  });

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get('/', async (req, res, next) => {
      if (typeof req.query.title !== 'string' || !req.query.title.trim()) {
        next();
        return;
      }
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const enriched = await injectShareMetaTags(rawHtml, req);
        const transformed = await vite.transformIndexHtml(req.originalUrl, enriched);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, { index: false }));
    app.get('*', async (req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (!fs.existsSync(indexFile)) {
        res.status(404).send('Build output not found.');
        return;
      }
      if (typeof req.query.title === 'string' && req.query.title.trim()) {
        const rawHtml = fs.readFileSync(indexFile, 'utf-8');
        const enriched = await injectShareMetaTags(rawHtml, req);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(enriched);
        return;
      }
      res.sendFile(indexFile);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Charma Movies server running on http://0.0.0.0:${PORT}`);
    getCatalog().catch((err) => console.warn('Initial catalog warm-up failed:', err));
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
