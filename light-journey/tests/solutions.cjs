// A known route for each original level. @ identifies a mechanism, not a node.
module.exports = [
  'a b c g',
  'a @r h b g',
  'a @r h b g',
  'a u @u b g',
  'a p a b c g',
  'a @r h b @q j c g',
  'a p a u @u b @r h g',
  'a p a h d e d h a @r h b g',
  'a h p h a @r h b u @u c j q j c @t j g',
  'a h p h a @r h b u @u c j q j c @t j d v g',
].map((route) => route.split(' '));
