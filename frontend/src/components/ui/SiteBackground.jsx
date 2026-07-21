import { useEffect, useRef } from 'react';
import { useIsMobile } from '../../hooks/useIsMobile';

const SiteBackground = () => {
  const isMobile = useIsMobile(768);
  const videoRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const play = async () => {
      try { await video.play(); } catch {}
    };
    play();
    video.addEventListener('loadeddata', play);
    return () => video.removeEventListener('loadeddata', play);
  }, []);

  return (
    <div
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
        zIndex: -1,
        opacity: isMobile ? 0.4 : 0.7,
      }}
    >
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        poster="/img/background/videoPoster.jpg"
        style={{
          position: 'absolute', top: 0, left: 0,
          width: '100%', height: '100%',
          objectFit: 'cover', objectPosition: 'center',
          display: isMobile ? 'none' : 'block',
        }}
      >
        <source src="/videos/about.mp4" type="video/mp4" />
      </video>
      <img
        src={isMobile ? '/img/background/backgroundMobile.jpg' : '/img/background/backgroundDesktop.jpg'}
        alt=""
        style={{
          position: 'absolute', top: 0, left: 0,
          width: '100%', height: '100%',
          objectFit: 'cover', objectPosition: 'center',
          display: isMobile ? 'block' : 'none',
        }}
      />
    </div>
  );
};

export default SiteBackground;
