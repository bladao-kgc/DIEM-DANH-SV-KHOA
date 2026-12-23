import { cva } from 'class-variance-authority';

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 active:translate-y-px motion-reduce:transform-none',
  {
    variants: {
      variant: {
        default: 'bg-green-600 text-white shadow-sm hover:bg-green-700',
        secondary: 'bg-green-50 text-green-800 border border-green-200 hover:bg-green-100',
        outline: 'border border-gray-200 bg-white text-gray-700 hover:bg-green-50 hover:border-green-300',
        ghost: 'text-gray-600 hover:bg-green-50 hover:text-green-800',
        destructive: 'bg-red-50 text-red-700 border border-red-200 hover:bg-red-100',
        link: 'text-green-700 underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 px-3 text-xs',
        lg: 'h-11 px-6 text-base',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors [&_svg]:size-3',
  {
    variants: {
      variant: {
        default: 'border-transparent bg-green-600 text-white',
        ok: 'bg-green-100 text-green-800 border-green-200',
        warn: 'bg-amber-100 text-amber-800 border-amber-200',
        bad: 'bg-red-100 text-red-700 border-red-200',
        gray: 'bg-gray-100 text-gray-600 border-gray-200',
        blue: 'bg-sky-100 text-sky-800 border-sky-200',
        outline: 'text-gray-600 border-gray-200',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export const cardClass = 'rounded-2xl border border-gray-200 bg-white shadow-sm';
