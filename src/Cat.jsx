// Котик денного сну: намальований частинами, бо емодзі — одна картинка й без спотворення потягнутися не може.
// Рух — .cat … у styles.css: задні лапи стоять, груди йдуть униз, передні лапи — вперед; розмір частин не міняється.
const leg = (x, y, c, cls) => <path class={cls} d={`M${x} ${y}V30`} stroke={c} stroke-width="4" stroke-linecap="round" />;
export const Cat = () => (
  <svg class="cat" viewBox="0 0 36 36" fill="none" aria-hidden="true">
    <path class="c-tail" d="M28 18C33 17 34 12 32 8.5C31 6.5 28.5 6.5 28 8" stroke="#F0A05A" stroke-width="3" stroke-linecap="round" />
    {leg(22.5, 22, '#D9813F')}
    <g class="c-body">
      {leg(14, 21, '#D9813F', 'c-leg far')}
      <path d="M12 19H25" stroke="#F6A85F" stroke-width="10.5" stroke-linecap="round" />
      <path d="M13 22.8H23" stroke="#FBCDB0" stroke-width="2.6" stroke-linecap="round" />
      <path d="M17 14.5V17.5M20.5 14.3V17.8M24 14.5V17.5" stroke="#B36B35" stroke-width="1.7" stroke-linecap="round" />
      {leg(10.5, 21, '#F6A85F', 'c-leg')}
      <g class="c-head">
        <path d="M5.5 9.5L6 3.5L10.5 7ZM10 7L14 3L14.5 9.5Z" fill="#F0A05A" stroke="#F0A05A" stroke-width="1.2" stroke-linejoin="round" />
        <circle cx="9.5" cy="12.5" r="6.3" fill="#F9B06A" />
        <ellipse cx="6.2" cy="15" rx="3" ry="2.3" fill="#FDE3D0" />
        <path d="M9.5 6.8V9M12.3 7.5V9.3" stroke="#B36B35" stroke-width="1.4" stroke-linecap="round" />
        <ellipse class="c-eye" cx="8" cy="11.8" rx="1" ry="1.350" fill="#3B2A22" />
        <circle cx="3.9" cy="14" r="1" fill="#3B2A22" />
      </g>
    </g>
    <ellipse cx="26" cy="20.5" rx="4" ry="4.8" fill="#F6A85F" />
    {leg(26.5, 22, '#F6A85F')}
  </svg>
);
