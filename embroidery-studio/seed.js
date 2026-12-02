const samples = [
  ['A – E', 'bang-a-e.webp', [
    [42, 56, 27.3, 'G622 G661 G561 G666 G866 G861 G727 G735 G626 9003 5860 G683 G623'],
    [151, 56, 27.3, 'G826 G755 5695 G771 5766 G955 G172 5763 G951 G725 G772 G625 G869'],
    [263, 61, 27.1, 'G713 G818 G816 9030 G915 G815 G549 G819 5675 G948 G921 G548 G994'],
    [374, 59, 27.6, 'G653 G882 G853 G752 G820 G817 G620 G777 G616 G952 G521 G621 5767'],
    [489, 59, 27.6, 'G878 G509 G637 5566 G839 G838 G747 5629 00344 G681 G707 G986 G639']
  ]],
  ['F – J', 'bang-f-j.webp', [
    [34, 60, 29.5, 'G529 G629 G911 G731 G630 G627 G712 G711 G831 G631 G834 G832'],
    [145, 62, 28.9, 'G941 G998 G720 G785 G789 G788 G833 G719 G835 G635 5568 G982'],
    [261, 64, 28.9, 'G532 G830 G933 G943 9031 G930 5728 G722 G553 G634 G632 5602'],
    [379, 62, 29.2, 'G562 G531 G829 G934 5580 G843 G022 9171 G743 G966 5740 G967'],
    [492, 63, 29, 'G550 G953 G874 G674 G628 G675 G542 G871 G528 5733 G828 G960']
  ]]
];
export const seed = samples.map(([range, image, columns], boardIndex) => ({
  id: 'sample-' + boardIndex,
  name: 'Bảng ' + range,
  image,
  labels: columns.flatMap(([x, y, step, codes], col) =>
    codes.split(' ').map((code, row) => ({
      id: col + '-' + row, code,
      x: x / 591, y: (y + step * row) / 391
    })))
}));
