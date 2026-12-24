import unittest
import numpy as np
from acceptance import accept_render

class Acceptance(unittest.TestCase):
    def test_uniform(self):
        for color in [(0,0,0),(255,255,255),(70,70,70),(10,27,149)]:
            self.assertFalse(accept_render(np.full((900,900,3),color,np.uint8)))

    def test_any_pixel(self):
        for pos in [(0,0),(899,899),(457,613)]:
            for channel in range(3):
                im=np.full((900,900,3),73,np.uint8)
                im[pos[0],pos[1],channel]+=1
                self.assertTrue(accept_render(im))

    def test_no_quantization(self):
        im=np.zeros((900,900,3),np.float32)
        im[-1,-1,-1]=np.nextafter(np.float32(0),np.float32(1))
        self.assertTrue(accept_render(im))

    def test_no_preview(self):
        with self.assertRaises(ValueError):
            accept_render(np.zeros((192,192,3),np.uint8))

if __name__=='__main__':unittest.main()
