/** Côté le plus long d'une photo après réduction — largement assez pour une fiche technique
 * affichée sur tablette ou imprimée, pour 200 à 500 Ko au lieu de 3 à 6 Mo sortis d'un téléphone. */
export const MAX_PHOTO_DIMENSION = 1600;
const JPEG_QUALITY = 0.85;

/** Formats qu'on ne réencode pas : un GIF perdrait son animation, un SVG n'a pas de pixels. */
const KEEP_AS_IS = new Set(['image/gif', 'image/svg+xml']);

/**
 * Réduit une photo avant envoi (JPEG, côté le plus long ≤ MAX_PHOTO_DIMENSION) : les envois
 * passent plus vite par le tunnel et le stockage reste léger. Renvoie le fichier d'origine si
 * le navigateur ne sait pas le décoder (ex. HEIC hors Safari) ou si la version réduite ne serait
 * pas plus légère — jamais d'échec à cause de la réduction elle-même.
 */
export async function resizeImage(file: File, maxDimension = MAX_PHOTO_DIMENSION): Promise<File> {
  if (!file.type.startsWith('image/') || KEEP_AS_IS.has(file.type)) return file;

  let bitmap: ImageBitmap;
  try {
    // Applique l'orientation EXIF : sans ça, une photo prise téléphone en portrait ressort couchée.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    return file;
  }

  try {
    const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return file;

    // Fond blanc : un PNG transparent converti en JPEG ressortirait sur fond noir.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob || (scale === 1 && blob.size >= file.size)) return file;

    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
    return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
