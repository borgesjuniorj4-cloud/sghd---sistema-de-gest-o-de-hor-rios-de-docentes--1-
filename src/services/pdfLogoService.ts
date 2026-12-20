export interface UniversityLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

const UNIVERSITY_LOGO_PATH = '/ul-logo.png';

let cachedLogo: UniversityLogoAsset | null = null;
let inFlightLoad: Promise<UniversityLogoAsset | null> | null = null;

export function getCachedUniversityLogo(): UniversityLogoAsset | null {
  return cachedLogo;
}

export function loadUniversityLogo(): Promise<UniversityLogoAsset | null> {
  if (cachedLogo) {
    return Promise.resolve(cachedLogo);
  }
  if (inFlightLoad) {
    return inFlightLoad;
  }
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve(null);
  }

  inFlightLoad = new Promise<UniversityLogoAsset | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width;
        const height = img.naturalHeight || img.height;
        if (!width || !height) {
          inFlightLoad = null;
          resolve(null);
          return;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          inFlightLoad = null;
          resolve(null);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/png');
        cachedLogo = { dataUrl, width, height };
        inFlightLoad = null;
        resolve(cachedLogo);
      } catch (err) {
        console.warn('Não foi possível converter o logotipo da universidade para PDF:', err);
        inFlightLoad = null;
        resolve(null);
      }
    };

    img.onerror = () => {
      console.warn('Não foi possível carregar o logotipo da universidade:', UNIVERSITY_LOGO_PATH);
      inFlightLoad = null;
      resolve(null);
    };

    img.src = UNIVERSITY_LOGO_PATH;
  });

  return inFlightLoad;
}

export function preloadUniversityLogo(): void {
  void loadUniversityLogo();
}
