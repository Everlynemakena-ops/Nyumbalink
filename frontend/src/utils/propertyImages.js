const localAssetModules = import.meta.glob(
  "../assets/properties/*.{png,jpg,jpeg,webp,avif}",
  { eager: true, import: "default" }
);

const localImagesByFile = Object.entries(localAssetModules).reduce(
  (acc, [path, url]) => {
    const fileName = path.split("/").pop()?.toLowerCase();
    if (fileName) acc[fileName] = url;
    return acc;
  },
  {}
);

const orderedLocalAssets = Object.values(localImagesByFile);

function resolveImageSrc(rawSrc) {
  if (!rawSrc || typeof rawSrc !== "string") return "";
  const trimmed = rawSrc.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const normalizedKey = trimmed
    .replace(/^(\.\/|\.\.\/|\/)?(src\/)?assets\/properties\//i, "")
    .toLowerCase();
  return localImagesByFile[normalizedKey] || trimmed;
}

export function getPropertyDetailImages(property) {
  const gallery = [];

  if (Array.isArray(property?.images)) {
    for (const item of property.images) {
      const candidate =
        typeof item === "string"
          ? item
          : item?.image || item?.image_url || item?.url || "";
      const resolved = resolveImageSrc(candidate);
      if (resolved && !gallery.includes(resolved)) {
        gallery.push(resolved);
      }
    }
  }

  if (property?.image_url) {
    const resolvedPrimary = resolveImageSrc(property.image_url);
    if (resolvedPrimary && !gallery.includes(resolvedPrimary)) {
      gallery.unshift(resolvedPrimary);
    }
  }

  if (gallery.length === 0 && orderedLocalAssets.length > 0) {
    const seed = String(property?.id || property?.title || "0");
    let hash = 0;
    for (let i = 0; i < seed.length; i += 1) {
      hash = (hash + seed.charCodeAt(i) * (i + 1)) % orderedLocalAssets.length;
    }
    gallery.push(orderedLocalAssets[hash]);
    orderedLocalAssets.forEach((assetUrl) => {
      if (!gallery.includes(assetUrl)) gallery.push(assetUrl);
    });
  }

  return gallery;
}