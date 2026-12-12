import unittest
from search_policy import check_graph, check_recipe

class SearchPolicyTest(unittest.TestCase):
    def test_rejects_structurally_equal_copies_in_masks(self):
        field = dict(op='fbm',seed=9)
        warp = dict(op='warp',a=field.copy(),b=dict(op='cells'))
        for op in ['mix','difference','add']:
            for a,b in [(field,warp),(warp,field)]:
                with self.assertRaises(ValueError):
                    check_graph(dict(layers=[dict(mask=dict(op=op,a=a,b=b))]))

    def test_displacement_can_stand_alone(self):
        f=dict(op='fbm',seed=1)
        check_graph(dict(op='warp',a=f,b=f))
        check_graph(dict(op='mix',a=f,b=dict(op='warp',a=dict(op='fbm',seed=2),b=f)))

    def test_inherited_recipe(self):
        with self.assertRaises(ValueError):
            check_recipe(dict(tune={'jump-ink':'braid'}))
        check_recipe(dict(tune={'jump-plates':'dust','jump-islands':'vortex'}))

    def test_parallel_variants(self):
        a=dict(op='hatching',field=dict(op='waves'),hatchSlope=3)
        b=dict(a,hatchSlope=-3)
        read=lambda x:dict(op='patternChannel',channel='coverage',source=x)
        with self.assertRaisesRegex(ValueError,'Parallel hatching'):
            check_graph(dict(op='mix',a=read(a),b=read(b)))
        with self.assertRaisesRegex(ValueError,'Parallel fbm'):
            check_graph(dict(op='mix',a=dict(op='fbm',frequency=1),b=dict(op='fbm',frequency=3)))

    def test_new_abstraction_cannot_hide_parallel_marks_in_a_mask(self):
        def channel(width):
            return dict(op='patternChannel',channel='coverage',
                        source=dict(op='hatching',lineWidth=width,a=dict(op='cells')))
        for op in ('mix','add','difference','subtract'):
            mask=dict(op=op,a=channel(.2),b=channel(.35))
            with self.subTest(op=op),self.assertRaisesRegex(ValueError,'Parallel hatching'):
                check_graph(dict(layers=[dict(mask=mask)]))
