import React from 'react';
import { blockLabel, blockSpoken, kindOf } from '../../shared/game.js';

const KIND_CLASS = ['num', 'plus', 'minus', 'times'];

export function Block({ id, className = '', ...rest }) {
  return (
    <div className={`block ${KIND_CLASS[kindOf(id)]} ${className}`} aria-label={blockSpoken(id)} {...rest}>
      <span>{blockLabel(id)}</span>
    </div>
  );
}
