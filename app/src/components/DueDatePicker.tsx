import React from 'react';
import { DateLang, dueDateToInputValue, inputValueToDueDate } from '../services/dates';

interface DueDatePickerProps {
  value: string;
  onChange: (displayValue: string) => void;
  language?: DateLang;
  className?: string;
  style?: React.CSSProperties;
  'aria-label'?: string;
  title?: string;
}

export const DueDatePicker: React.FC<DueDatePickerProps> = ({
  value,
  onChange,
  language = 'de',
  className,
  style,
  title,
  ...rest
}) => {
  return (
    <input
      type="date"
      className={className}
      style={style}
      value={dueDateToInputValue(value)}
      onChange={e => onChange(inputValueToDueDate(e.target.value, language))}
      title={title}
      {...rest}
    />
  );
};
