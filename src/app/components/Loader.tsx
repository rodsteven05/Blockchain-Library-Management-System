import React from 'react';

const Loader = () => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-[#060b18]/90 backdrop-blur-sm">
      <div className="h-16 w-16 animate-spin rounded-full border-4 border-emerald-400/20 border-t-emerald-400"></div>
      <p className="text-sm font-medium tracking-wide text-slate-300">Please wait...</p>
    </div>
  );
};

export default Loader;
