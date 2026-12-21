import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Eye, Download, ArrowLeft, User } from 'lucide-react';
import { LAM_CATEGORIES, LAM_RESOURCES, LamResource, formatFileSize, lamResourceUrl } from '../lib/lamResources';

const PAGE_TITLE = 'Library Automation Masterclass (LAM) Resources';
const PAGE_DESCRIPTION =
  'Access training materials, presentations, practical assignments and programme resources from the Library Automation Masterclass.';

const ResourceCard: React.FC<{ resource: LamResource }> = ({ resource }) => {
  const url = lamResourceUrl(resource);
  return (
    <article
      className="bg-white rounded-2xl border border-slate-200 p-6 flex flex-col justify-between shadow-card hover:shadow-card-hover hover:border-brand-blue transition-all"
      data-testid="lam-resource"
    >
      <div>
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-xl bg-brand-blue-light text-brand-blue flex items-center justify-center flex-shrink-0" aria-hidden="true">
            <FileText className="w-5 h-5" />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-white bg-brand-dark px-2 py-0.5 rounded">PDF</span>
            <span className="text-xs text-slate-500">
              {resource.pages} {resource.pages === 1 ? 'page' : 'pages'} · {formatFileSize(resource.sizeBytes)}
            </span>
          </div>
        </div>

        <h3 className="font-serif text-lg sm:text-xl font-bold text-brand-dark mt-4 leading-snug">
          {resource.title}
        </h3>

        {resource.presenter && (
          <p className="mt-2 text-sm text-slate-600 flex items-start gap-1.5">
            <User className="w-4 h-4 mt-0.5 text-brand-blue flex-shrink-0" aria-hidden="true" />
            <span>
              <span className="font-semibold text-slate-700">{resource.presenter}</span>
              {resource.presenterRole && <span className="block text-xs text-slate-500">{resource.presenterRole}</span>}
            </span>
          </p>
        )}

        {resource.note && (
          <p className="mt-3 text-xs text-slate-500 italic">{resource.note}</p>
        )}
      </div>

      <div className="pt-5 mt-5 border-t border-slate-200 flex flex-col sm:flex-row gap-3">
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 inline-flex items-center justify-center gap-2 bg-brand-dark hover:bg-brand-blue text-white px-4 py-2.5 rounded-lg text-sm font-semibold transition-colors"
          aria-label={`View PDF: ${resource.title}`}
        >
          <Eye className="w-4 h-4" aria-hidden="true" />
          <span>View PDF</span>
        </a>
        <a
          href={url}
          download={resource.file}
          className="flex-1 inline-flex items-center justify-center gap-2 border-2 border-brand-dark text-brand-dark hover:bg-brand-dark hover:text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
          aria-label={`Download PDF: ${resource.title}`}
        >
          <Download className="w-4 h-4" aria-hidden="true" />
          <span>Download PDF</span>
        </a>
      </div>
    </article>
  );
};

export const LamResourcesPage: React.FC = () => {
  useEffect(() => {
    const previous = document.title;
    document.title = `${PAGE_TITLE} | The Digital Librarian`;
    return () => { document.title = previous; };
  }, []);

  const totalPages = LAM_RESOURCES.reduce((sum, r) => sum + r.pages, 0);

  return (
    <div className="bg-white min-h-screen">
      {/* Header */}
      <div className="bg-brand-dark text-white py-16 lg:py-20 border-b border-blue-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Link
            to="/upskilling-library"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white mb-6 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Upskilling Library</span>
          </Link>
          <div className="max-w-3xl space-y-3">
            <span className="text-xs uppercase tracking-widest text-brand-blue font-bold">
              Library Automation Masterclass
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-normal text-white">
              {PAGE_TITLE}
            </h1>
            <p className="text-base text-slate-300 leading-relaxed">{PAGE_DESCRIPTION}</p>
            <p className="text-sm text-slate-400">
              {LAM_RESOURCES.length} documents · {totalPages} pages · Free PDF downloads
            </p>
          </div>
        </div>
      </div>

      {/* Categories */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 space-y-16">
        {LAM_CATEGORIES.map(category => {
          const items = LAM_RESOURCES.filter(r => r.category === category.id);
          if (items.length === 0) return null;
          return (
            <section key={category.id} id={category.id} aria-labelledby={`${category.id}-heading`}>
              <div className="max-w-2xl mb-8">
                <h2 id={`${category.id}-heading`} className="font-serif text-2xl sm:text-3xl font-bold text-brand-dark">
                  {category.title}
                </h2>
                <p className="text-sm text-slate-600 mt-1">{category.description}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {items.map(resource => <ResourceCard key={resource.id} resource={resource} />)}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
};
