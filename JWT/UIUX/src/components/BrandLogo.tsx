import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: number;
  variant?: 'light' | 'dark';
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ 
  className = 'w-7 h-7', 
  size = 28,
}) => {
  return (
    <div 
      className={`relative inline-flex items-center justify-center shrink-0 rounded-lg overflow-hidden ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src="/logo.png"
        alt="DeployCore Logo"
        className="w-full h-full object-cover rounded-lg"
      />
    </div>
  );
};
