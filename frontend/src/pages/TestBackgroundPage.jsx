import { useEffect, useRef } from 'react';

const TestBackgroundPage = () => {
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
    <div style={{
      position: 'fixed', inset: 0,
      backgroundColor: '#020308',
    }}>
      <video
        ref={videoRef}
        autoPlay
        loop
        muted
        playsInline
        poster="/img/background/videoPoster.jpg"
        style={{
          position: 'absolute', inset: 0,
          width: '100%', height: '100%',
          objectFit: 'cover', objectPosition: 'center',
          opacity: 0.7,
        }}
      >
        <source src="/videos/about.mp4" type="video/mp4" />
      </video>
      <div style={{
        position: 'relative', zIndex: 1,
        color: '#fff', fontFamily: 'monospace',
        padding: 40, fontSize: 14,
      }}>
        <p>Background Test Page</p>
        <p style={{ opacity: 0.5 }}>Using same about.mp4 video from blindsight.space.</p>
      </div>
    </div>
  );
};

export default TestBackgroundPage;
