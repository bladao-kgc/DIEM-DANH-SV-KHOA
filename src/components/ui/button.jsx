import { cn } from '@/lib/utils';
import { buttonVariants } from './styles';

export function Button({ className, variant, size, asChild, children, ...props }) {
  if (asChild && children && typeof children === 'object') {
    const Child = children.type;
    return <Child {...children.props} className={cn(buttonVariants({ variant, size }), children.props.className, className)} />;
  }
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props}>{children}</button>;
}
