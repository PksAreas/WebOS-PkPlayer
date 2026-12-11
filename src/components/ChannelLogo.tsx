import React, { useState } from 'react';

interface ChannelLogoProps {
  name: string;
  logo?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const ChannelLogo: React.FC<ChannelLogoProps> = React.memo(({ name, logo, size = 'md' }) => {
  const [failed, setFailed] = useState(false);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  if (logo && !failed) {
    return (
      <div className={`channel-logo channel-logo-${size}`}>
        <img
          src={logo}
          alt={name}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      </div>
    );
  }

  return (
    <div className={`channel-logo channel-logo-${size} is-fallback`}>
      <span>{initials || 'TV'}</span>
    </div>
  );
});
