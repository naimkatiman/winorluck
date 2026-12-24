`three.js` is three.js 0.186.0 (MIT), bundled once with esbuild and only the parts the scenes use. One change: the light that
lacquer takes away from the paint below uses `EnvironmentBRDF` instead of `F_Schlick`, because the original draws dark rims on glossy edges.
`film.js` changes the shader text of all paints once, when the page loads (film curve, uneven gloss, a lamp that stands near the set).
`post.js` adds the floor, shade where things touch, glowing bulbs and the speed tiers.
`models/` were made for this site with [Sculta](https://github.com/wrong-nebula/sculta) and Blender. They contain no downloaded assets.
