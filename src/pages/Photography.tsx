import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import AnimatedSection from '../components/AnimatedSection';
import Lightbox from '../components/Lightbox';
import { createPhotoManifest, Photo, getWebpUrl } from '../utils/photoLoader';
import { PHOTO_MANIFEST } from '../data/photoManifest';

// Masonry grid tuning: the grid uses tiny 4px rows and each card spans as many
// rows as its aspect ratio needs; `grid-auto-flow: dense` back-fills the holes.
const ROW_UNIT = 4;
const GAP = 16;
const DEFAULT_RATIO = 1; // height / width until the image has loaded
const MIN_RATIO = 0.66;
const MAX_RATIO = 1.5;

const getRowSpan = (photo: Photo, ratio: number | undefined, colWidth: number, colCount: number): number => {
  const isWide = Boolean(photo.wide) && colCount > 1;
  const width = isWide ? colWidth * 2 + GAP : colWidth;
  const r = ratio ?? DEFAULT_RATIO;
  // Wide photos keep their exact ratio (uncropped); others are clamped like before
  const clamped = isWide ? r : Math.min(Math.max(r, MIN_RATIO), MAX_RATIO);
  return Math.max(1, Math.round((width * clamped + GAP) / ROW_UNIT));
};

// Photo card component - displays image only, no names or tags
const PhotoCard: React.FC<{
  photo: Photo;
  onRatio: (id: number, ratio: number) => void;
  onOpen: () => void;
}> = ({ photo, onRatio, onOpen }) => {
  const [imageLoaded, setImageLoaded] = useState(false);
  const [imageError, setImageError] = useState(false);

  const handleImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (img.naturalWidth > 0) {
      onRatio(photo.id, img.naturalHeight / img.naturalWidth);
    }
    setImageLoaded(true);
  };

  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={imageError}
      aria-label={`Open photo: ${photo.alt}`}
      className="relative block w-full h-full overflow-hidden rounded-xl group cursor-zoom-in transition-all duration-300 hover:shadow-card-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500 disabled:cursor-default"
    >
      {/* Loading skeleton */}
      {!imageLoaded && !imageError && (
        <div className="absolute inset-0 bg-gradient-to-r from-gray-200 via-gray-100 to-gray-200 dark:from-gray-700 dark:via-gray-800 dark:to-gray-700 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
        </div>
      )}

      {/* Error state */}
      {imageError && (
        <div className="w-full h-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center">
          <div className="text-center">
            <div className="text-gray-300 dark:text-gray-600 text-4xl mb-2">📷</div>
            <div className="text-gray-400 dark:text-gray-500 text-xs">
              Failed to load photo
            </div>
          </div>
        </div>
      )}

      {/* Main image */}
      {!imageError && (
        <picture>
          {getWebpUrl(photo.url) && (
            <source srcSet={getWebpUrl(photo.url)} type="image/webp" />
          )}
          <img
            src={photo.url}
            alt={photo.alt}
            loading="lazy"
            decoding="async"
            className={`w-full h-full object-cover transition-all duration-500 group-hover:scale-105 ${
              imageLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            onLoad={handleImageLoad}
            onError={() => setImageError(true)}
          />
        </picture>
      )}
    </button>
  );
};

// Category filter button component
const CategoryButton: React.FC<{
  label: string;
  isSelected: boolean;
  onClick: () => void;
}> = ({ label, isSelected, onClick }) => (
  <button
    onClick={onClick}
    className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-200 ${
      isSelected
        ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900 shadow-md'
        : 'border border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 hover:text-gray-900 dark:hover:text-white hover:border-gray-300 dark:hover:border-gray-600'
    }`}
  >
    {label}
  </button>
);

// Display labels for each folder category
const CATEGORY_LABELS: Record<string, string> = {
  cherry: 'Cherry',
  trendyol: 'Trendyol',
  japan: 'Japan',
  korea: 'Korea',
  USA: 'USA',
  canada: 'Canada',
};

// Main Photography component
const Photography: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read active filter from URL (?filter=Cherry)
  const activeFilter = searchParams.get('filter') ?? '';

  // Generate photos from manifest
  const photos: Photo[] = useMemo(() => {
    return createPhotoManifest(PHOTO_MANIFEST);
  }, []);

  // Derive available categories from manifest folder keys
  const categories = useMemo(() => {
    return Object.keys(PHOTO_MANIFEST).map(folder => ({
      key: folder,
      label: CATEGORY_LABELS[folder] ?? folder,
    }));
  }, []);

  // Set filter
  const handleFilterSelect = useCallback((label: string) => {
    if (label === activeFilter) {
      // Deselect
      setSearchParams({});
    } else {
      setSearchParams({ filter: label });
    }
  }, [activeFilter, setSearchParams]);

  // Masonry measurements: read the real column width/count from the grid
  const gridRef = useRef<HTMLDivElement>(null);
  const [grid, setGrid] = useState({ colWidth: 300, colCount: 4 });
  const [ratios, setRatios] = useState<Record<number, number>>({});
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;

    const measure = () => {
      const tracks = getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean);
      const colWidth = parseFloat(tracks[0]);
      if (!Number.isNaN(colWidth)) {
        setGrid({ colWidth, colCount: tracks.length });
      }
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const handleRatio = useCallback((id: number, ratio: number) => {
    setRatios(prev => (prev[id] === ratio ? prev : { ...prev, [id]: ratio }));
  }, []);

  const closeLightbox = useCallback(() => setLightboxIndex(null), []);

  // Clear filter
  const clearFilter = useCallback(() => {
    setSearchParams({});
  }, [setSearchParams]);

  // Filter photos by selected category (match folder name, case-insensitive)
  const displayedPhotos = useMemo(() => {
    if (!activeFilter) {
      // Shuffle when showing all
      return [...photos].sort(() => Math.random() - 0.5);
    }

    return photos.filter(photo =>
      photo.folder.toLowerCase() === activeFilter.toLowerCase()
    );
  }, [photos, activeFilter]);

  return (
    <div className="min-h-screen">
      <div className="container mx-auto px-4 py-16 md:py-24 max-w-6xl">
        {/* Header section */}
        <AnimatedSection>
          <div className="text-center mb-12">
            <p className="text-sm font-medium text-primary-600 dark:text-primary-400 uppercase tracking-wider mb-3">Gallery</p>
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight mb-4">
              Photography
            </h1>
            <p className="text-lg text-gray-600 dark:text-gray-400 max-w-2xl mx-auto">
              Snapshots from my travels, hobbies, and life moments
            </p>
          </div>
        </AnimatedSection>

        {/* Category filter buttons */}
        <AnimatedSection delay={0.1}>
          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {categories.map(({ key, label }) => (
              <CategoryButton
                key={key}
                label={label}
                isSelected={activeFilter.toLowerCase() === label.toLowerCase()}
                onClick={() => handleFilterSelect(label)}
              />
            ))}
            {activeFilter && (
              <button
                onClick={clearFilter}
                className="px-3 py-1.5 rounded-full text-sm font-medium text-gray-500 dark:text-gray-400 hover:text-primary-600 dark:hover:text-primary-400 transition-colors underline"
              >
                Clear
              </button>
            )}
          </div>
        </AnimatedSection>

        {/* Photo gallery (masonry) */}
        <div
          ref={gridRef}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-4"
          style={{ gridAutoRows: `${ROW_UNIT}px`, gridAutoFlow: 'row dense' }}
        >
          {displayedPhotos.map((photo, index) => (
            <div
              key={`${activeFilter}-${photo.id}`}
              className={photo.wide ? 'sm:col-span-2' : undefined}
              style={{
                gridRowEnd: `span ${getRowSpan(photo, ratios[photo.id], grid.colWidth, grid.colCount)}`,
                paddingBottom: `${GAP}px`,
              }}
            >
              <AnimatedSection delay={Math.min(index, 12) * 0.05} className="h-full">
                <PhotoCard
                  photo={photo}
                  onRatio={handleRatio}
                  onOpen={() => setLightboxIndex(index)}
                />
              </AnimatedSection>
            </div>
          ))}
        </div>

        {/* Empty state */}
        {displayedPhotos.length === 0 && (
          <AnimatedSection delay={0.3}>
            <div className="text-center py-16">
              <div className="text-gray-300 dark:text-gray-600 text-6xl mb-4">📷</div>
              <p className="text-gray-500 dark:text-gray-400 text-lg mb-4">
                No photos found for this category
              </p>
              <button
                onClick={clearFilter}
                className="text-primary-600 dark:text-primary-400 hover:underline"
              >
                Show all photos
              </button>
            </div>
          </AnimatedSection>
        )}
      </div>

      <Lightbox
        photos={displayedPhotos}
        index={lightboxIndex}
        onClose={closeLightbox}
        onNavigate={setLightboxIndex}
      />
    </div>
  );
};

export default Photography;
