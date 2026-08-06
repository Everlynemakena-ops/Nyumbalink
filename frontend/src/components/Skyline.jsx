const BUILDINGS = [
  { w: 46, d: 46, h: 100, left: 0, front: "#2F5D8A", top: "#5C8AB8", side: "#1F3C5C", delay: "0s" },
  { w: 38, d: 38, h: 150, left: 52, front: "#C89B4A", top: "#E3C589", side: "#9B762F", delay: "0.6s" },
  { w: 50, d: 50, h: 80, left: 100, front: "#2F5D8A", top: "#5C8AB8", side: "#1F3C5C", delay: "1.1s" },
  { w: 34, d: 34, h: 190, left: 160, front: "#F7F4EC", top: "#FFFFFF", side: "#C9C3B2", delay: "0.3s" },
  { w: 44, d: 44, h: 120, left: 204, front: "#2F5D8A", top: "#5C8AB8", side: "#1F3C5C", delay: "0.9s" },
];

export default function Skyline() {
  return (
    <div className="hero-skyline" aria-hidden="true">
      <div className="hero-skyline__scene">
        {BUILDINGS.map((b, i) => (
          <div
            key={i}
            className="building"
            style={{
              "--w": `${b.w}px`,
              "--d": `${b.d}px`,
              "--h": `${b.h}px`,
              left: `${b.left}px`,
              animationDelay: b.delay,
            }}
          >
            <div className="building__front" style={{ background: b.front }} />
            <div className="building__top" style={{ background: b.top }} />
            <div className="building__side" style={{ background: b.side }} />
          </div>
        ))}
        <div className="hero-skyline__ground" />
      </div>
    </div>
  );
}
