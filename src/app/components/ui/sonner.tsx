"use client";

import { Toaster as Sonner, ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      position="bottom-right"
      gap={8}
      toastOptions={{
        classNames: {
          toast:
            'group flex items-start gap-3 !rounded-xl !border !border-white/10 !bg-[#1E293B] !shadow-2xl !shadow-black/50 !text-slate-100 !text-sm !font-medium !py-3.5 !px-4',
          title: '!text-slate-100 !font-semibold !text-sm',
          description: '!text-slate-400 !text-xs !mt-0.5',
          success: '!border-l-[3px] !border-l-emerald-500',
          error:   '!border-l-[3px] !border-l-rose-500',
          warning: '!border-l-[3px] !border-l-amber-500',
          info:    '!border-l-[3px] !border-l-sky-500',
          closeButton: '!text-slate-500 hover:!text-slate-300 !bg-transparent !border-0',
          actionButton: '!bg-emerald-500/20 !text-emerald-400 hover:!bg-emerald-500/30 !rounded-lg !text-xs !font-semibold',
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
