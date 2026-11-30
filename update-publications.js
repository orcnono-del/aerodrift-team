/**
 * Script de mise à jour automatique de publications.json pour AéroDrift Team.
 * - Récupère les dernières vidéos depuis le flux XML public YouTube.
 * - Conserve les publications existantes des autres réseaux (TikTok, Instagram, Facebook, Discord).
 * - Écrit un fichier publications.json propre et horodaté à la racine.
 */

const fs = require('fs');
const path = require('path');

const OUTPUT_FILE = path.join(process.cwd(), 'publications.json');
const YOUTUBE_FEED_URL = 'https://www.youtube.com/feeds/videos.xml?user=A%C3%A9roDriftTeam';
const FALLBACK_YT_URL = 'https://www.youtube.com/c/A%C3%A9roDriftTeam';
const FALLBACK_YT_IMAGE = 'https://placehold.co/1000x620/120e1a/d8b4fe?text=YouTube+%E2%80%A2+AeroDrift+Team';

// Décode les entités XML courantes dans les titres récupérés
function decodeXmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}

// Charge les publications non-YouTube déjà présentes dans publications.json
function loadExistingNonYouTubeItems(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.items)) {
      return [];
    }
    return parsed.items.filter((item) => item && item.network !== 'youtube');
  } catch (error) {
    console.warn('Avertissement : lecture de publications.json impossible :', error.message);
    return [];
  }
}

// Récupère les dernières vidéos depuis le flux public YouTube
async function fetchLatestYouTubeItems(limit = 3) {
  try {
    const response = await fetch(YOUTUBE_FEED_URL, {
      headers: { 'User-Agent': 'AeroDriftTeam-Bot/1.0' }
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const xml = await response.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, limit);

    return entries.map((match, index) => {
      const entryXml = match[1];
      const rawTitle = (entryXml.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || 'Vidéo YouTube AéroDrift Team';
      const videoId = ((entryXml.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/) || [])[1] || '').trim();
      const linkMatch = entryXml.match(/<link[^>]*href="([^"]+)"/);
      const href = (linkMatch && linkMatch[1]) ? linkMatch[1].trim() : FALLBACK_YT_URL;

      return {
        id: `yt-${videoId || index + 1}`,
        mediaType: 'video',
        network: 'youtube',
        networkLabel: 'YouTube',
        title: decodeXmlEntities(rawTitle),
        description: 'Publication automatique depuis la chaîne YouTube AéroDrift Team.',
        url: href,
        image: videoId
          ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
          : FALLBACK_YT_IMAGE
      };
    });
  } catch (error) {
    console.warn('Avertissement : récupération YouTube impossible :', error.message);
    return [];
  }
}

// Exécute la fusion et écrit le fichier publications.json
async function run() {
  try {
    const existingItems = loadExistingNonYouTubeItems(OUTPUT_FILE);
    const ytItems = await fetchLatestYouTubeItems(3);

    // Conserve l'unicité par identifiant et limite à 9 publications
    const merged = [...ytItems, ...existingItems];
    const seenIds = new Set();
    const uniqueItems = [];

    for (const item of merged) {
      const key = String(item.id || `${item.network}-${item.title}`);
      if (!seenIds.has(key)) {
        seenIds.add(key);
        uniqueItems.push(item);
      }
    }

    const payload = {
      updatedAt: new Date().toISOString(),
      items: uniqueItems.slice(0, 9)
    };

    fs.writeFileSync(OUTPUT_FILE, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    console.log(`Succès : ${OUTPUT_FILE} mis à jour (${payload.items.length} éléments).`);
  } catch (error) {
    console.error('Erreur critique lors de la mise à jour de publications.json :', error);
    process.exitCode = 1;
  }
}

run();
