// Reproducible routes with the optional crystal. @ means operate and await the device.
// Long clicks in 19 and 20 also cross the bridge hub; the regular walk still counts both steps.
module.exports = [
  { path: 'a h a @m g', steps: 5 },
  { path: 'a h a @m1 b @m2 g', steps: 7 },
  { path: 'a @p h a @p b g', steps: 7 },
  { path: 'a @f1 b h b @f2 c @f3 g', steps: 9 },
  { path: 'a @m1 b @p @p c h c @m2 d @f g', steps: 12 },
  { path: 'a p @raft b h b p @raft c g', steps: 10 },
  { path: 'a h a p @raft c @m g', steps: 8 },
  { path: 'a @a b @f c h c g', steps: 8 },
  { path: 'a b p @raft c @m h c @bridge d @f g', steps: 15 },
  { path: 'a @bridge b p @raft i h i p @raft c l @lift d @m @q @q @f1 e @f2 g', steps: 22 },
];
