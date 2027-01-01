import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { pickLocalCamera } from './cameraSelection.ts';

describe('pickLocalCamera', () => {
  it('skips a linked phone and virtual cameras listed ahead of the webcam', () => {
    const cameras = [
      { label: "Asha's Galaxy (Windows Virtual Camera)" },
      { label: 'Lenovo Virtual Camera' },
      { label: 'Integrated IR Camera' },
      { label: 'Integrated Camera (2ef4:5202)' },
    ];
    assert.equal(pickLocalCamera(cameras), cameras[3]);
  });

  it('picks nothing while labels are hidden', () => {
    assert.equal(pickLocalCamera([{ label: '' }]), undefined);
  });
});
