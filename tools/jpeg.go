// Convert the generator's PPM stream on stdin to a compact JPEG on stdout.
package main

import (
	"bufio"
	"fmt"
	"image"
	"image/jpeg"
	"io"
	"os"
)

func main() {
	in := bufio.NewReader(os.Stdin)
	var width, height, limit int
	if n, err := fmt.Fscanf(in, "P6\n%d %d\n%d\n", &width, &height, &limit); n != 3 || err != nil || limit != 255 || width < 1 || width > 4096 || height < 1 || height > 4096 {
		panic("invalid terrain stream header")
	}
	raw := make([]byte, width*height*3)
	if _, err := io.ReadFull(in, raw); err != nil {
		panic(err)
	}
	atlas := image.NewRGBA(image.Rect(0, 0, width, height))
	for i, j := 0, 0; i < len(raw); i, j = i+3, j+4 {
		copy(atlas.Pix[j:j+3], raw[i:i+3])
		atlas.Pix[j+3] = 255
	}
	if err := jpeg.Encode(os.Stdout, atlas, &jpeg.Options{Quality: 91}); err != nil {
		panic(err)
	}
}
