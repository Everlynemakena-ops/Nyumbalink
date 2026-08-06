import { useState } from "react";

export default function PhotoCarousel({ images = [] }) {
  const [index, setIndex] = useState(0);

  if (!images.length) {
    return <div className="carousel carousel--empty">No photos available</div>;
  }

  const prev = () => setIndex((i) => (i - 1 + images.length) % images.length);
  const next = () => setIndex((i) => (i + 1) % images.length);

  return (
    <div className="carousel">
      <img src={images[index].url} alt={images[index].caption || "Property photo"} />
      {images.length > 1 && (
        <>
          <button className="carousel__nav carousel__nav--prev" onClick={prev} aria-label="Previous photo">
            ‹
          </button>
          <button className="carousel__nav carousel__nav--next" onClick={next} aria-label="Next photo">
            ›
          </button>
          <div className="carousel__dots">
            {images.map((_, i) => (
              <span key={i} className={i === index ? "active" : ""} onClick={() => setIndex(i)} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
