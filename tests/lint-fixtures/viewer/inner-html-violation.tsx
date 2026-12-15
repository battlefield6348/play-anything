// Deliberate violation: rendering HTML strings in the viewer.
export function render(el: HTMLElement, label: string) {
  el.innerHTML = label;
  el.insertAdjacentHTML('beforeend', label);
  el['innerHTML'] = label;
  el.setHTMLUnsafe(label);
  document.write(label);
  return <div dangerouslySetInnerHTML={{ __html: label }} />;
}
