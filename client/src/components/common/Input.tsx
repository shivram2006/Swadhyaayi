import React, { useState } from 'react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { Eye, EyeOff } from 'lucide-react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  error,
  leftIcon,
  rightIcon,
  className,
  id,
  type,
  ...props
}) => {
  const inputId = id || props.name || Math.random().toString(36).substring(2, 9);
  const isPasswordField = type === 'password';
  const [showPassword, setShowPassword] = useState(false);
  const resolvedType = isPasswordField ? (showPassword ? 'text' : 'password') : type;
  const hasRightElement = Boolean(rightIcon) || isPasswordField;

  return (
    <div className="w-full">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-medium text-[#a1a1a6] mb-1.5">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <div className="absolute left-3 flex items-center pointer-events-none text-[#85858b]">
            {leftIcon}
          </div>
        )}
        <input name="input-input-1"
          id={inputId}
          type={resolvedType}
          className={twMerge(
            clsx(
              'w-full bg-[#0f0f10] border border-white/[0.08] rounded-lg text-sm text-[#ededed] placeholder-[#85858b] h-10 px-3.5 transition-colors focus:outline-none focus:border-white/[0.24] disabled:opacity-50',
              leftIcon && 'pl-9',
              hasRightElement && 'pr-10',
              error && 'border-[#e5484d] focus:border-[#e5484d]',
              className
            )
          )}
          {...props}
        />
        {isPasswordField ? (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            title={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 flex items-center text-[#85858b] hover:text-[#ededed] transition-colors focus:outline-none focus-visible:text-[#ededed]"
          >
            {showPassword ? <EyeOff className="w-4 h-4" strokeWidth={1.75} /> : <Eye className="w-4 h-4" strokeWidth={1.75} />}
          </button>
        ) : (
          rightIcon && (
            <div className="absolute right-3 flex items-center text-slate-500">
              {rightIcon}
            </div>
          )
        )}
      </div>
      {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
    </div>
  );
};
