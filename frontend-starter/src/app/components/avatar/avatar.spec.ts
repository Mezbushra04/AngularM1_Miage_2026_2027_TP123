import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { AvatarComponent } from './avatar';

describe('AvatarComponent', () => {
  it('affiche les initiales sans photo', () => {
    const f = TestBed.createComponent(AvatarComponent);
    f.componentRef.setInput('name', 'Mez Bushra');
    f.detectChanges();
    expect(f.nativeElement.querySelector('.fallback').textContent.trim()).toBe('MB');
    expect(f.nativeElement.querySelector('img')).toBeNull();
  });
  it('affiche la photo quand elle existe', () => {
    const f = TestBed.createComponent(AvatarComponent);
    f.componentRef.setInput('name', 'Léa');
    f.componentRef.setInput('src', 'data:image/png;base64,AAAA');
    f.detectChanges();
    expect(f.nativeElement.querySelector('img').alt).toBe('Photo de Léa');
  });
});
