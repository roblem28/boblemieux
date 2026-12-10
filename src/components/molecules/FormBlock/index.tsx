import classNames from 'classnames';
import * as React from 'react';

import { Annotated } from '@/components/Annotated';
import { DynamicComponent } from '@/components/components-registry';
import { mapStylesToClassNames as mapStyles } from '@/utils/map-styles-to-class-names';

export default function FormBlock(props) {
    const formRef = React.useRef<HTMLFormElement>(null);
    const [status, setStatus] = React.useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
    const { elementId, className, fields = [], submitLabel, styles = {} } = props;

    if (fields.length === 0) {
        return null;
    }

    // Netlify Forms: the form is registered by the static copy in public/__forms.html,
    // and submissions are posted there as URL-encoded form data.
    async function handleSubmit(event) {
        event.preventDefault();
        setStatus('sending');
        try {
            const data = new FormData(formRef.current);
            const response = await fetch('/__forms.html', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: new URLSearchParams(data as any).toString()
            });
            if (!response.ok) {
                throw new Error(`Form submit failed: ${response.status}`);
            }
            formRef.current?.reset();
            setStatus('sent');
        } catch (error) {
            console.error(error);
            setStatus('error');
        }
    }

    const textAlign = mapStyles({ textAlign: styles.self?.textAlign ?? 'left' });

    if (status === 'sent') {
        return (
            <Annotated content={props}>
                <div className={classNames(className, textAlign)} id={elementId} role="status">
                    <p className="text-lg">Thanks, your message is on its way. I&apos;ll get back to you soon.</p>
                </div>
            </Annotated>
        );
    }

    return (
        <Annotated content={props}>
            <form className={className} name={elementId} id={elementId} onSubmit={handleSubmit} ref={formRef}>
                <div className="grid gap-6 sm:grid-cols-2">
                    <input type="hidden" name="form-name" value={elementId} />
                    <p className="hidden" aria-hidden="true">
                        <label>
                            Leave this empty: <input name="bot-field" tabIndex={-1} autoComplete="off" />
                        </label>
                    </p>
                    {fields.map((field, index) => {
                        return <DynamicComponent key={index} {...field} />;
                    })}
                </div>
                <div className={classNames('mt-8', textAlign)}>
                    <button
                        type="submit"
                        disabled={status === 'sending'}
                        className="inline-flex items-center justify-center px-5 py-4 text-lg transition border-2 border-current hover:bottom-shadow-6 hover:-translate-y-1.5 disabled:opacity-60"
                    >
                        {status === 'sending' ? 'Sending…' : submitLabel}
                    </button>
                    {status === 'error' && (
                        <p className="mt-4" role="alert">
                            Sorry, that didn&apos;t send. Please try again, or reach me on LinkedIn.
                        </p>
                    )}
                </div>
            </form>
        </Annotated>
    );
}
