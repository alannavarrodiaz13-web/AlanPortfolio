export default function Freedom(){
  const path="/photos/artyy.jpg";
  return <div className="freedom" aria-hidden="true">
    <div className="freedom-frame">
      <img src={globalThis.portfolioPhotos?.[path]??path} alt="" fetchPriority="high"/>
      <i className="reflection"/>
    </div>
  </div>;
}
