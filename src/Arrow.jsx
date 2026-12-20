export default function Arrow({direction="right"}){
  return <svg className="arrow-icon" aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
    <path transform={"rotate("+({right:0,left:180,down:90,upRight:-45})[direction]+" 12 12)"} d="M3 12h18m-7-7 7 7-7 7"/>
  </svg>;
}
