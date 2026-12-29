import { ErrorList } from './const';
import { RangeInputUpdateType as Field } from './Enums';
import { IOutputPropsInterface, RangeSplitContainerComponent } from './RangeSplitContainerComponent';

function setup(input: string) {
    const container = new RangeSplitContainerComponent({
        rows: 2,
        customErrors: false,
        children: (props: IOutputPropsInterface) => props
    });

    // Simulate synchronous setState for callback tests without mounting React.
    container.setState = (update, callback) => {
        const changes = typeof update === 'function' ? update(container.state, container.props) : update;
        Object.assign(container.state, changes);
        if (callback) callback();
    };

    const read = (): IOutputPropsInterface => container.render();
    read().inputParser(input);

    // RangeInputComponent calls these on change and blur, respectively.
    function enter(row: number, field: Field, value: string) {
        read().dataChangeHandler(row, 0, value, field);
        read().dataUpdateCallback(row, 0, value, field);
    }

    return { read, enter };
}

describe('RangeSplitContainerComponent', () => {
    it('normalizes reversed endpoints and splits a count across disjoint ranges', () => {
        const { read, enter } = setup('T5-T3, T8, T10-T12');
        expect(read().countStore).toEqual({ total: 7, used: 0, unUsed: 7 });

        enter(0, Field.Total, '6');

        expect(read().dataState[0]).toMatchObject([
            { first: 3, last: 5, total: 3 },
            { first: 8, last: 8, total: 1 },
            { first: 10, last: 11, total: 2 }
        ]);
        expect(read().countStore).toEqual({ total: 7, used: 6, unUsed: 1 });
    });

    it.each(['4,4', '1-3,3-5'])('rejects duplicate values in %s', input => {
        const { read } = setup(input);
        expect(read().errors).toEqual([ErrorList.DuplicateInputError]);
        expect(read().countStore).toEqual({ total: 0, used: 0, unUsed: 0 });
    });

    it('clears assignments on malformed input and accepts a corrected range', () => {
        const { read, enter } = setup('1-4');
        enter(0, Field.Total, '2');
        expect(read().countStore.used).toBe(2);

        read().inputParser('1--4');
        expect(read().errors).toEqual([ErrorList.InvalidInputFormatError]);
        expect(read().countStore).toEqual({ total: 0, used: 0, unUsed: 0 });
        expect(read().dataState[0]).toMatchObject([{ first: undefined, last: undefined, total: undefined }]);

        read().inputParser('6-8');
        expect(read().errors).toEqual([]);
        expect(read().countStore).toEqual({ total: 3, used: 0, unUsed: 3 });
    });

    it('rejects overlapping assignments without consuming the available endpoint', () => {
        const { read, enter } = setup('1-5');
        enter(0, Field.From, '2');
        enter(0, Field.To, '3');
        expect(read().dataState[0][0]).toMatchObject({ first: 2, last: 3, total: 2, valid: true });

        enter(1, Field.From, '3');
        enter(1, Field.To, '4');
        expect(read().dataState[1][0]).toMatchObject({ valid: false, error: ErrorList.InvalidInputError });
        expect(read().countStore).toEqual({ total: 5, used: 2, unUsed: 3 });

        enter(1, Field.From, '4');
        expect(read().dataState[1][0]).toMatchObject({ first: 4, last: 4, total: 1, valid: true });
        expect(read().dataState[1][0].error).toBeUndefined();
        expect(read().countStore).toEqual({ total: 5, used: 3, unUsed: 2 });
    });

    it('rejects counts above the remaining capacity and restores cleared values for reuse', () => {
        const { read, enter } = setup('1-4');
        enter(0, Field.Total, '2');
        enter(1, Field.Total, '3');
        expect(read().dataState[1][0]).toMatchObject({ valid: false, error: ErrorList.InvalidInputError });
        expect(read().countStore).toEqual({ total: 4, used: 2, unUsed: 2 });

        enter(0, Field.Total, '');
        expect(read().countStore).toEqual({ total: 4, used: 0, unUsed: 4 });

        enter(1, Field.Total, '4');
        expect(read().dataState[1]).toMatchObject([{ first: 1, last: 4, total: 4, valid: true }]);
        expect(read().dataState[1][0].error).toBeUndefined();
        expect(read().countStore).toEqual({ total: 4, used: 4, unUsed: 0 });
    });
});
