const PATH_IMAGE_FILES = [
  'Gemini_Generated_Image_115vbm115vbm115v.webp',
  'Gemini_Generated_Image_2tioob2tioob2tio.webp',
  'Gemini_Generated_Image_3xmxyx3xmxyx3xmx.webp',
  'Gemini_Generated_Image_45ud9945ud9945ud.webp',
  'Gemini_Generated_Image_50267l50267l5026.webp',
  'Gemini_Generated_Image_637rsp637rsp637r.webp',
  'Gemini_Generated_Image_811y8u811y8u811y.webp',
  'Gemini_Generated_Image_aqpv0maqpv0maqpv.webp',
  'Gemini_Generated_Image_blqyablqyablqyab.webp',
  'Gemini_Generated_Image_dul7gpdul7gpdul7.webp',
  'Gemini_Generated_Image_dx9cnddx9cnddx9c.webp',
  'Gemini_Generated_Image_eeyopweeyopweeyo.webp',
  'Gemini_Generated_Image_enu5zyenu5zyenu5.webp',
  'Gemini_Generated_Image_hfswc7hfswc7hfsw.webp',
  'Gemini_Generated_Image_ioo3rwioo3rwioo3.webp',
  'Gemini_Generated_Image_la6t1ela6t1ela6t.webp',
  'Gemini_Generated_Image_nw47m2nw47m2nw47.webp',
  'Gemini_Generated_Image_qioreoqioreoqior.webp',
  'Gemini_Generated_Image_tljss9tljss9tljs.webp',
  'Gemini_Generated_Image_wfilgqwfilgqwfil.webp',
];

export const INCURSION_PATH_IMAGE_OPTIONS = PATH_IMAGE_FILES.map((file, index) => ({
  number: index + 1,
  src: `/assets/path/${file}`,
}));
