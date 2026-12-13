interface ProjectCoverArtworkProps {
  housingType: "subsidi" | "komersil";
  status: "active" | "sold_out";
  name: string;
  coverUrl?: string | null;
}

export function ProjectCoverArtwork({
  housingType,
  status,
  name,
  coverUrl,
}: ProjectCoverArtworkProps) {
  if (coverUrl) {
    return (
      <div className="bento-media">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={coverUrl}
          alt={`Foto sampul ${name}`}
          width={640}
          height={400}
          loading="lazy"
        />
      </div>
    );
  }

  if (status === "sold_out") {
    return (
      <div
        className="bento-media"
        role="img"
        aria-label={`Ilustrasi tampak depan ${name}`}
      >
        <svg viewBox="0 0 640 360" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="640" height="360" fill="#FEF2F2" />
          <rect y="264" width="640" height="96" fill="#FEE2E2" />
          <path
            d="M160 176L320 96L480 176V276H160V176Z"
            fill="#FFFFFF"
            stroke="#DC2626"
            strokeWidth="4"
          />
          <rect x="288" y="202" width="64" height="74" rx="6" fill="#DC2626" />
        </svg>
      </div>
    );
  }

  if (housingType === "komersil") {
    return (
      <div
        className="bento-media"
        role="img"
        aria-label={`Ilustrasi tampak depan ${name}`}
      >
        <svg viewBox="0 0 640 360" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect width="640" height="360" fill="#FFF7ED" />
          <rect y="264" width="640" height="96" fill="#FFEDD5" />
          <rect
            x="132"
            y="108"
            width="236"
            height="168"
            rx="8"
            fill="#FFFFFF"
            stroke="#EA580C"
            strokeWidth="4"
          />
          <rect
            x="348"
            y="148"
            width="160"
            height="128"
            rx="8"
            fill="#FFEDD5"
            stroke="#EA580C"
            strokeWidth="4"
          />
          <rect x="168" y="144" width="68" height="48" rx="4" fill="#EA580C" />
          <rect x="260" y="144" width="68" height="48" rx="4" fill="#EA580C" />
          <rect x="384" y="188" width="88" height="88" rx="6" fill="#15803D" />
        </svg>
      </div>
    );
  }

  return (
    <div
      className="bento-media"
      role="img"
      aria-label={`Ilustrasi tampak depan ${name}`}
    >
      <svg viewBox="0 0 640 360" fill="none" xmlns="http://www.w3.org/2000/svg">
        <rect width="640" height="360" fill="#DCFCE7" />
        <rect y="256" width="640" height="104" fill="#BBF7D0" />
        <path
          d="M120 176L320 76L520 176V276H120V176Z"
          fill="#FFFFFF"
          stroke="#15803D"
          strokeWidth="4"
        />
        <path
          d="M96 184L320 68L544 184"
          stroke="#166534"
          strokeWidth="8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="282" y="196" width="76" height="80" rx="8" fill="#15803D" />
        <rect
          x="164"
          y="192"
          width="76"
          height="52"
          rx="6"
          fill="#F0FDF4"
          stroke="#15803D"
          strokeWidth="3"
        />
        <rect
          x="400"
          y="192"
          width="76"
          height="52"
          rx="6"
          fill="#F0FDF4"
          stroke="#15803D"
          strokeWidth="3"
        />
      </svg>
    </div>
  );
}

